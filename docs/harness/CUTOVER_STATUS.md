# Cutover attempt — 2026-12-19 17:20 UTC

Order requested: deploy Worker → verify preview → move DNS → verify host.
Outcome: **the Worker bundle is built and the cutover is scripted; the deploy itself is
blocked on one credential.**

## Where each step stands

| Step | State | Evidence |
| --- | --- | --- |
| wrangler present | ✅ | `npx wrangler --version` → 4.176.0, `node_modules/.bin/wrangler` |
| 1. Build (`ADAPTER=cloudflare`) | ✅ | `✔ done`; `.svelte-kit/cloudflare/_worker.js` written, 16 MB of assets; the fix is in the bundle — `dubTotal` and `subbed: eps.length` appear in `.svelte-kit/output/server/entries/endpoints/api/v1/_...path_/_server.ts.js`, `hasDub` ×4 in `chunks/store.js` |
| 1. `wrangler deploy` | ❌ **blocked** | see errors below |
| 2. Verify Worker preview | ⏳ not yet possible | current live preview still stale: `dubbed 0, subbed 0, flagged 0/1180` from `https://cloudhubv2-app.REDACTED_EMAIL.workers.dev/api/v1/watch/one-piece-xamk74?ep=1` |
| 3. DNS move | ❌ blocked (same credential) | zone `4kun.top` not reachable: `GET /zones?name=4kun.top` → `9109 Invalid access token` |
| 4. Verify host | ❌ unchanged | `curl -I https://ch.4kun.top` → `server: Vercel`, `x-vercel-id: cle1::iad1::…`, `x-vercel-cache: MISS`; `ch.4kun.top` resolves to `cname.vercel-dns.com` (`76.76.21.22`) |

## The verbatim failures

```
$ CLOUDFLARE_API_TOKEN="$Cloudflare_API_Token" CLOUDFLARE_ACCOUNT_ID=4ab0…580d8 npx wrangler deploy
✘ [ERROR] A request to the Cloudflare API
  (/accounts/4ab0504b25174d8116bfb9d014b580d8/workers/services/cloudhubv2-app) failed.
  Authentication error [code: 10000]

✘ [ERROR] A request to the Cloudflare API (/accounts) failed.
  Invalid access token [code: 9109]

$ curl -H "Authorization: Bearer $Cloudflare_API_Token" \
       https://api.cloudflare.com/client/v4/user/tokens/verify
{"success":false,"errors":[{"code":1000,"message":"Invalid API Token"}],"result":null}
```

The only Cloudflare credential in this environment is `Cloudflare_API_Token` (53 chars,
`cfat_…`), and Cloudflare rejects it. `wrangler whoami` reports no cached OAuth session,
`~/.wrangler` holds no credentials, the repo has no `.dev.vars`, Vercel's production env
carries no `CLOUDFLARE_*` value, and there is no `.github/workflows` to trigger a
secret-backed deploy.

`wrangler dev` cannot stand in either: the Worker binds Hyperdrive and miniflare stops
with "you should use a local Postgres connection string … HYPERDRIVE".

## What is missing, exactly

One token on account `4ab0504b25174d8116bfb9d014b580d8`, scoped to:

- **Account → Workers Scripts: Edit** (publish `cloudhubv2-app`, attach the custom domain)
- **Zone `4kun.top` → DNS: Edit** (replace the `ch.4kun.top` CNAME)
- **Account → Account Settings: Read** (wrangler's `/accounts` lookup)

## Then it is one command

```bash
cd /workspace/project/ReAnime
git checkout cf-migration && git pull --ff-only
CLOUDFLARE_API_TOKEN=… ./scripts/cutover-worker.sh
```

`scripts/cutover-worker.sh` does, in order: verify the token and account → build with
`ADAPTER=cloudflare` → `wrangler deploy` → print the Worker preview counters (expect
`dubbed 1164`) → delete the Vercel CNAME → `POST /accounts/…/workers/domains` for
`ch.4kun.top` on `cloudhubv2-app` → re-check headers (expect `server: cloudflare`, no
`x-vercel-*`) and counters. `--keep-records` skips the delete if you would rather attach
the domain by hand from the dashboard.

Fallback with no Cloudflare credential: the Vercel deploy quota resets 2026-12-20
17:05 UTC, after which `npx vercel deploy --prod --token "$VERCEL_TOKEN" --yes` on
`cf-migration` publishes the same fix.
