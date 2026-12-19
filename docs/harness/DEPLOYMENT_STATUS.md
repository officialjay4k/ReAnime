# Deployment status (2026-12-16)

The dub availability fix (`4706009` on `main`, `0e05d9e`/`d8d2f2a` on `cf-migration`)
is committed and pushed, verified on a local `adapter-node` build, and **not yet on
`ch.4kun.top`**: every deployment path is closed by credentials or quota, not by code.

| Path | State | Evidence |
| --- | --- | --- |
| Vercel REST deploy (`POST /v13/deployments`) | **quota spent for the day** | `payment_required`, `api-deployments-free-per-day` `{total:100, remaining:0, reset:1797786352671}` |
| Vercel git integration | **not linked** — pushes create no deployment | after pushing `0e05d9e` and an empty trigger commit, `/v6/deployments` still lists `bd88f410` as newest |
| Vercel deploy hook | none exists | `deployHooks` absent from the project object; every `deploy-hooks` path answers `not_found` |
| Cloudflare DNS (cutover) | token invalid | `GET /user/tokens/verify` → `Invalid API Token` |
| `wrangler deploy` (Worker) | not authenticated | `wrangler whoami` → "You are not authenticated" |

Production still runs `bd88f410`, which predates the fix, so
`https://ch.4kun.top/api/v1/watch/one-piece-xamk74` keeps answering `dubbed: 0`.

## Recovery, once the quota resets (or a token is supplied)

```bash
cd /workspace/project/ReAnime
git fetch origin && git checkout cf-migration && git pull --ff-only

# 1. Deploy the branch production already tracks.
npx vercel deploy --prod --token "$VERCEL_TOKEN" --yes

# 2. Verify.
curl -s https://ch.4kun.top/api/v1/watch/one-piece-xamk74 \
  | jq '{sub: .anime.subbed, dub: .anime.dubbed, flagged: [.episodes[] | select(.dub)] | length}'
# expected: {"sub":1180,"dub":1164,"flagged":1164}
```

`cf-migration` is the branch every recent production deployment carries; `main` holds
the same fix for the canonical line.

Local proof that the code is right (both runs on the same commit):

```bash
ADAPTER=node npm run build && PORT=12001 node build
curl -s localhost:12001/api/v1/watch/one-piece-xamk74 | jq '.anime.dubbed'   # 1164
curl -s localhost:12001/watch/one-piece-xamk74 | grep -o 'DUB [0-9]*'        # DUB 1164
```
