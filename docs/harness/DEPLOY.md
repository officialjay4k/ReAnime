# Deploying

## Where it goes

| target | how | status |
|---|---|---|
| `ch.4kun.top` | Cloudflare Worker (`wrangler.toml`) | live, **behind `main`** |
| Vercel | `adapter-vercel` default build | not used |
| a VPS | `ADAPTER=node npm run build`, then `node build` | used for local audit runs |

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
node scripts/verify-edge.mjs https://ch.4kun.top   # edge surface, walks the player's chain
node scripts/verify-live.mjs https://ch.4kun.top   # hydration on the main routes
AUDIT_BASE=https://ch.4kun.top node scripts/audit-cache.mjs
```

`verify-edge` follows master → variant → segment and fails if a ranged segment
does not answer 206, so it catches the nesting mistake a string check misses.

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
