# Member hygiene

The member table on the live document held 193 accounts that were not people:
every test that signed up left a row, because the staging server inherited
`DATABASE_URL` from the shell and so wrote to production.

## Rules

1. A test never touches production. `playwright.config.ts` starts its own server
   with `DATABASE_URL` blanked on `REANIME_DATA_DIR=.tmp/e2e-store`;
   `e2e/global-setup.ts` wipes that store and `e2e/global-teardown.ts` deletes it.
   `e2e/flows.spec.ts` refuses a non-local `BASE_URL` unless `ALLOW_PROD_TESTS=1`.
2. A throwaway address cannot register. `src/lib/server/email-guard.ts` rejects the
   RFC 2606 domains (`example.com`, `*.test`, `*.invalid`, `*.localhost`) and the
   usual disposable inboxes. `ALLOW_TEST_EMAILS=1` stands it down for the local
   server only.
3. Anything that creates an account sweeps it. `scripts/qa-actions.mjs` deletes its
   account and that account's rows before and after it runs.

## Why the config alone was not enough

Three things had to be true for an account to land in production, and two of them
were invisible in the config:

1. **`reuseExistingServer`.** Playwright reuses whatever answers on the target
   port. A server started earlier from a shell that exported `DATABASE_URL`
   writes every signup to the live document, and the `webServer` env block —
   which blanks the variable — is never applied because that process is not
   started. This was the actual leak: a stale `node server.js` on `:12003` with
   `DATABASE_URL` set, answering every flow run.
2. **The flows created accounts and kept them.** `signInAs` signs up on demand
   and nothing removed the row afterwards.
3. **The QA scripts swept only on the happy path.** `qa-actions.mjs` deleted its
   account at the end of the run and only when `DATABASE_URL` was present, so a
   failed step left the account behind; `qa-ui.mjs` never deleted at all.

## What holds the line now

| Layer           | Mechanism                                                                                                                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Store           | `playwright.config.ts` `webServer.env` blanks `DATABASE_URL` and pins `REANIME_DATA_DIR=.tmp/e2e-store`; `src/lib/server/pg.ts` refuses a real database when `REANIME_TEST_STORE=1`                                                          |
| Server identity | `e2e/global-setup.ts` reads `/api/v1/health?fresh=1` and **aborts the run** unless the answer says `database: "json"` — a reused server on a real database cannot be mistaken for the test one. `e2e/flows.spec.ts` re-checks in `beforeAll` |
| Per test        | `e2e/flows.spec.ts` records every session it creates and `afterEach` calls `POST /api/v1/test/account-delete` with that session; `describeFlows` skips on a non-local target                                                                 |
| Per script      | `scripts/lib/qa-account.mjs` deletes by session cookie (no database credential needed) and installs `uncaughtException`/`unhandledRejection` handlers, so a crash still sweeps; `qa-ui.mjs` and `qa-actions.mjs` both use it                 |
| Net effect      | `npm run test:e2e` runs under `scripts/user-count-guard.mjs`, which reads the member count before and after and fails the run if it moved                                                                                                    |
| CI              | `.github/workflows/visual.yml` blanks `DATABASE_URL` in the e2e job, asserts the health payload says `json` before running, and points the production screenshot job at `e2e/visual.spec.ts` only                                            |

Verified: 13 flow tests create and delete accounts, `member count 0 -> 0 (+0)`,
and a simulated crash mid-run deletes its account before the process exits. The
guard itself was tested against the real failure: with a `node server.js` holding
`DATABASE_URL` on `:12003`, the flow run aborts in `global-setup` with
`database=postgres` and no test executes; production stayed at 2.

## Purging

```bash
npm run users:purge          # one pass over the live schema, with a backup
PG_SCHEMA=cloudhub npm run users:purge
```

The script classifies by throwaway email domain or probe username prefix, protects
real members through `REANIME_KEEP` (default: the owner, J5rdyn), prints a REVIEW
line for anything it cannot classify instead of guessing, writes the document to
`.tmp/` before applying, and stamps a new `reset_token`.

## Why a purge can come back

`mergeDocs` is additive: a row missing from the remote copy is indistinguishable
from a row this isolate has not written yet. A warm isolate that has held the
document since before a purge therefore puts the removed rows back on its next
commit — the count went 2 → 255 → 2 within minutes of the first purge.

`reset_token` in the document generation fixes it: when the remote token differs,
the remote wins outright and the local copy is dropped (`refreshStore` and the
inline-write retry both honour it, `tests/merge-docs.test.ts`). **That fix is in
`main` and `cf-migration` but not deployed**, so until the next deploy the only
thing that holds is a repeating purge:

```bash
npm run users:watch          # one round every two minutes, prints before -> after
```

The watchdog is a mitigation, not the fix. Once the deploy lands, one purge is
enough.

## Current state (2026-12-16)

| Where                          | Accounts              | Note                                     |
| ------------------------------ | --------------------- | ---------------------------------------- |
| `reanime` document (the truth) | 2 — `J5rdyn`, `owner` | verified twice, `scripts/qa-cleanup.mjs` |
| `cloudhub`                     | 2                     |                                          |
| `reanime_audit` + pfp schemas  | 0                     |                                          |
| live worker isolates           | 2 after recycle       | see below                                |

The live count varies because `/api/v1/health?store=1` reports the document an
isolate holds in memory, and isolates that were warm before the purge still hold
their pre-purge copy: six samples gave `2, None, 3, None, 2, 3`, and one isolate
still answered 3 after seven idle minutes. The stored document was 2 throughout
and the purge held — no stale isolate wrote its extra row back, because an isolate
only commits when it serves a write. The last check, after the stale isolates had
recycled, read **2 both live and stored**, so the divergence closed on its own.
The deploy that carries `reset_token` makes that permanent by rejecting a stale
isolate's write; it is still blocked, because `npx wrangler deploy` cannot
authenticate and no admin endpoint would push a purge through a warm isolate
(there is no user-delete route; `/admin/import` would need the owner's password).

The one test account removed was `e2evo236c`. Since then the document has held at
2 across four full unit runs, two flow runs, and a run with `DATABASE_URL`
exported in the shell.

An earlier duplicate `J5rdyn` row is no longer present. Should one reappear it is
protected by `REANIME_KEEP` — the keep list protects the username, not a second
row for it — and has to be removed by hand.
