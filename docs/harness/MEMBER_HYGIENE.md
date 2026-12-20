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

## Current state (2026-12-21)

| schema                                         | accounts                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| `reanime` (live)                               | 3 — `owner` Admin, `J5rdyn` Admin, one duplicate `J5rdyn` User row on the owner's email |
| `cloudhub`                                     | 2                                                                                       |
| `reanime_audit`, `reanime_pfp`, `reanime_pfp3` | 0                                                                                       |

The duplicate `J5rdyn` row is kept: it carries the owner's email, so it is not
removed automatically. It holds no data of its own and can be merged by hand.
