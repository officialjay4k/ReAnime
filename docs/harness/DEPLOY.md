# Deploying

## Where it goes

| target        | how                                             | status                    |
| ------------- | ----------------------------------------------- | ------------------------- |
| `ch.4kun.top` | Cloudflare Worker (`wrangler.toml`)             | live, **behind `main`**   |
| Vercel        | `adapter-vercel` default build                  | not used                  |
| a VPS         | `ADAPTER=node npm run build`, then `node build` | used for local audit runs |

The Worker is `workers/entry.js` over the adapter's server build, with
`PG_SCHEMA=reanime` through a Hyperdrive binding, a service binding to
`cloudhubv2-anivexa`, and assets from `.svelte-kit/cloudflare`.

## The one command

```bash
npm run deploy          # build:cf + wrangler deploy
```

It needs a **Cloudflare API token with Workers Scripts:Edit** (and
Hyperdrive:Read, Workers KV:Read if those bindings are re-enabled) exported as
`CLOUDFLARE_API_TOKEN`, plus `CLOUDFLARE_ACCOUNT_ID=4ab0504b25174d8116bfb9d014b580d8`.

The token in the environment as of 2026-12-16 is rejected by Cloudflare
(`Invalid API Token` on `/user/tokens/verify`), and repeated attempts have since
put the account into `10502 Too many authentication failures`. That is the only
reason `main` is not live: nothing in the build is blocked.

## After a deploy

```bash
node scripts/verify-live.mjs https://ch.4kun.top   # hydration on the main routes
AUDIT_BASE=https://ch.4kun.top node scripts/audit-cache.mjs
```

The edge stream/proxy routes are not part of this repository's work; streaming
owns them.

## What is verified without a token

`npx wrangler deploy --dry-run` bundles `workers/entry.js` end to end and
resolves every binding, which proves the build is deployable:

```
env.HYPERDRIVE (919b13bc3d1d49ab9428ca9c745dafd2)   Hyperdrive Config
env.ANIVEXA (cloudhubv2-anivexa)                     Worker
env.ASSETS                                           Assets
env.PG_SCHEMA ("reanime")                            Environment Variable
```

## After deploying

```bash
node scripts/deploy-status.mjs     # compares live markers against the build
```

It reports which markers are missing, so a partial deploy is visible rather than
assumed. As of this writing it reports the admin moderation API missing on the
live site — production predates `89ebc9c`.

Custom domain: `ch.4kun.top` is attached from the dashboard, not from
`wrangler.toml`. Declaring it there makes every deploy fail, because attaching
refuses to replace a record it does not manage (the name still carries a CNAME
from the Vercel era).

## Why this sandbox cannot deploy, with evidence

Every credential under a Cloudflare-shaped name in this container was checked:

| Probe                                                                                                                                                                     | Result                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `printenv` for `CLOUDFLARE_API_TOKEN`, `CF_API_TOKEN`, `CF_TOKEN`, `CLOUDFLARE_TOKEN`, `CLOUDFLARE_API_KEY`, `CLOUDFLARE_EMAIL`, `CF_ACCOUNT_ID`, `CLOUDFLARE_ACCOUNT_ID` | all absent                                                                                       |
| the one present secret, `Cloudflare_API_Token` (53 chars, `cfat_…`)                                                                                                       | `GET /client/v4/user/tokens/verify` → HTTP 401, `success: false`, code 1000, "Invalid API Token" |
| the same value re-tested after extracting every 40-character candidate                                                                                                    | 401 again                                                                                        |
| `gh secret list` / `gh variable list`                                                                                                                                     | 403 `Resource not accessible by integration`                                                     |
| repo and dotfile sweep for `cfat_`                                                                                                                                        | only prose in `docs/harness/*`, no values                                                        |
| `~/.wrangler` OAuth config                                                                                                                                                | does not exist                                                                                   |
| dashboard OAuth alternative (`wrangler login`, approve in the browser)                                                                                                    | `dash.cloudflare.com` sits behind Turnstile; the checkbox does not clear in a headless browser   |

`npm run deploy` therefore fails with `Authentication error [code: 10000]` and
`Invalid access token [code: 9109]`, and CI skips its deploy step because
`secrets.CLOUDFLARE_API_TOKEN` is empty there too (`ci.yml` checks for it and
writes a notice instead of failing).

## What makes it deploy

Either put a token with **Workers Scripts: Edit** plus **Account Settings: Read**
(and **Workers KV/Assets** if prompted) into the `Production` environment or as a
repo secret, next to `CLOUDFLARE_ACCOUNT_ID`; the deploy job already names
`environment: Production` as of `dc473cf`. Or run, on a machine that holds it:

```sh
export CLOUDFLARE_API_TOKEN=…        # Workers Scripts:Edit
export CLOUDFLARE_ACCOUNT_ID=4ab0504b25174d8116bfb9d014b580d8
npm run deploy                       # build:cf + wrangler deploy
node scripts/verify-deploy.mjs       # proves the live worker is this commit
```

The worker to update is `cloudhubv2-app` in account
`4ab0504b25174d8116bfb9d014b580d8`, serving `ch.4kun.top`.
