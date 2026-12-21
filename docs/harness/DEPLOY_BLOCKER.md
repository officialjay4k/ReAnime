# The worker deploy has no working credential

`npm run deploy` cannot reach Cloudflare from this machine, and CI cannot either.
Both fixes below are on `main` with CI green; they are simply not on
`https://ch.4kun.top` yet, which is why the live site still shows the old build.

## Evidence, 2026-12-21

| Check                                                                              | Result                                                                          |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `api.cloudflare.com/client/v4/user/tokens/verify` with `Cloudflare_API_Token`      | `{"success":false,"errors":[{"code":1000,"message":"Invalid API Token"}]}`      |
| `api.cloudflare.com/client/v4/accounts/<acct>/workers/scripts` with the same token | `{"success":false,"errors":[{"code":10000,"message":"Authentication error"}]}`  |
| `gh secret list`                                                                   | `403 Resource not accessible by integration` — no secret access from this token |
| CI run `50723917995` deploy job                                                    | `CLOUDFLARE_API_TOKEN is not set; the worker was not deployed`                  |
| `curl https://ch.4kun.top/home \| grep -c "bg-sky-400/10"`                         | `0` — live build predates commit `abd3bf1`                                      |

`wrangler.toml` already names the worker (`cloudhubv2-app`) and the account id is
in the R2 endpoint (`4ab0504b25174d8116bfb9d014b580d8`), so the only missing piece
is a token that carries **Workers Scripts: Edit** for that account.

## What unblocks it (one of these)

1. Replace the `Cloudflare_API_Token` secret in this environment with a live token
   that has `Workers Scripts: Edit`, then `npm run deploy`.
2. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub repository
   secrets; the existing `deploy` job in `.github/workflows/ci.yml` runs
   `npx wrangler deploy` and `scripts/verify-deploy.mjs` on every push to `main`.
3. Connect the repository to Cloudflare Workers Builds in the dashboard — pushes
   then deploy without any token here.

Until one of those exists, every commit is verified locally (`svelte-check`,
519 tests, `build:cf`, headless probes against a local `wrangler dev -p 12020`)
and pushed to `main`; nothing else is pending on our side.
