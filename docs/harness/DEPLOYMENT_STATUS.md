# Deployment status

Updated 2026-12-19, 6:56 PM EST.

## Target

Cloudflare Worker `cloudhubv2-app`, zone `4kun.top`, production host
`https://ch.4kun.top`. Vercel is cold rollback only and is not used for deploy or
verification.

## Current state: build ready, deploy blocked

| Step | State |
|------|-------|
| `ADAPTER=node npx vite build` | passes (exit 0) |
| `ADAPTER=cloudflare npx vite build` | passes (exit 0) |
| `npx wrangler deploy` | **blocked**: `Invalid access token` (9109 / 1000) |
| Live verification on `ch.4kun.top` | not possible until the token is replaced |

The `Cloudflare_API_Token` in this environment is rejected by
`GET /user/tokens/verify` (`success:false`, code 1000) and by `wrangler whoami`
(code 9109). Nothing else in the deploy path is missing: the Worker build
completes and the runtime configuration (Hyperdrive binding, `DATABASE_URL`
secret, R2 binding) is already in `wrangler.toml`.

## Once a valid token is available

```bash
cd /workspace/project/ReAnime
ADAPTER=cloudflare npx vite build
CLOUDFLARE_API_TOKEN=<valid token> npx wrangler deploy
curl -sI https://ch.4kun.top | grep -i '^server:'   # expect: server: cloudflare
```

Then confirm the two things this session changed, against the live host:

```bash
node scripts/audit-persistence.mjs https://ch.4kun.top
for i in 1 2 3; do curl -s -o /dev/null -w '%{time_starttransfer}\n' https://ch.4kun.top/; done
```

The persistence audit should report 9/9 and the first byte should land under a
second on a cold isolate, because `hooks.server.ts` now bounds the cold start at
3 s and falls back to the colo copy instead of waiting out a 10 s deadline.

## 2026-12-20 — both paths blocked, code is pushed

`main` is at `6b48b21` (admin bans/moderation/request approval, snow fix, guide
contrast) and both deploy routes are closed from this workspace:

| Path | State | Evidence |
| --- | --- | --- |
| Vercel (what serves `ch.4kun.top` today) | **rate limited** | commit status on `6b48b21`: `Vercel failure — Deployment rate limited, retry in 24 hours` |
| Cloudflare Worker | **blocked** | `GET /user/tokens/verify` with `Cloudflare_API_Token` → `{"success":false,"errors":[{"code":1000,"Invalid API Token}]}`; `wrangler whoami` finds no session |

So the live host still answers 404 on `/api/v1/admin/requests`, which is exactly
the marker `npm run deploy:check` now prints as `MISS`. Nothing in the build is
at fault: the same endpoint answers 401 locally.

What would unblock it, in order of least work: wait out Vercel's 24-hour build
window (a push already sits on `main`, so the next successful build picks it up),
or replace `Cloudflare_API_Token` with a token scoped to Workers Scripts + the
`4kun.top` zone on account `4ab0504b25174d8116bfb9d014b580d8`.

