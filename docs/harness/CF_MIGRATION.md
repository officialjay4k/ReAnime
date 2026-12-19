# Cloudflare migration (branch `cf-migration`)

Goal: run the same SvelteKit app on Workers without touching the live Vercel
path (`ch.4kun.top`) or DNS. `ADAPTER` picks the target; nothing else changes.

| `ADAPTER` | Output | Where it runs |
| --- | --- | --- |
| unset | `.vercel/output` | Vercel, `nodejs22.x` (live) |
| `node` | `build/` | VPS, `node build` |
| `cloudflare` | `.svelte-kit/cloudflare` | Workers + static assets |

## What changed

- `@sveltejs/adapter-cloudflare@7.2.10` and `wrangler@4` as dev dependencies.
  The 10.x line wants `@sveltejs/kit@3`, this repo is on 2.70.
- `wrangler.toml`: `nodejs_compat`, `workers_dev = true`, static assets bound as
  `ASSETS`, and a `HYPERDRIVE` binding.
- `src/app.d.ts`: declares `App.Platform` (`env.HYPERDRIVE`, `ctx.waitUntil`).
- `src/lib/server/pg.ts`: `setDatabaseUrl()` takes the connection string from the
  binding, and `closePool()` closes the pool per request.
- `src/hooks.server.ts`: reads the binding, enables the Workers code paths, and
  hands background work to `ctx.waitUntil`.

## Three Workers-only bugs that had to be fixed

These are not cosmetic; each one turned into a hard 500.

1. **Writes were shared across requests.** `db.ts` kept one module-level write
   promise and `flush()` awaited it. A Worker cancels a finished request's I/O,
   so that promise never settled and the next write request hung
   ("runtime canceled this request because it detected that your Worker's code
   had hung"). Fix: `setInlineWrites(true)` — each request persists its own
   snapshot inline.
2. **The feed refresh promise was shared the same way.** Fix:
   `setInlineFeeds(true)` — refresh per request, bounded to 2.5 s so the endpoint
   always answers.
3. **The pg pool handed sockets across requests.** Workers scope a socket to the
   request that opened it, so reusing a pooled connection cancelled the next
   request. Fix: `closePool()` after `flush()` whenever `platform.ctx` exists.

Reads were also guarded: `data-path.ts` and `db.ts` no longer throw when
`node:fs` is absent, they fall back to the bundled snapshots.

## Local verification (workerd, not Node)

`wrangler dev --local` against a local Postgres standing in for Hyperdrive
(`localConnectionString` in `wrangler.toml`):

```
/api/v1/health            200  {"database":"postgres","users":1}
/                         200  31 KB
/home                     200  471 KB
/news                     200  124 KB (live RSS)
/anime/attack-on-titan-p9y2p9   200  110 KB
/watch/attack-on-titan-p9y2p9   200  190 KB, 25 ep-cards
/api/v1/anime/search?q=a  200
/api/v1/stream/resolve    200  real provider ladder
/api/v1/chat/stream       200  SSE: event online + batch
/api/v1/auth/human        200  PoW challenge
/api/v1/auth/signup       200  account created (Admin, first user)
```

Persistence proof: signup wrote the document, the Worker was restarted,
`/api/v1/health` still reported `users: 1`, and Postgres held
`reanime.state` `id=main`, `version=2`, one user. Six sequential requests after
the fixes were all 200 (before them, every request following a DB write was
cancelled).

## Blocked on the Cloudflare side

`Cloudflare_API_Token` in the environment is rejected by the API
(`code 9109 / 1000 / 10000: Invalid API Token`), and `DATABASE_URL` is absent,
so these two steps cannot run:

```
npx wrangler hyperdrive create reanime-supabase --connection-string="$DATABASE_URL"
npx wrangler deploy            # workers.dev only
```

Nothing was deployed, no DNS record was touched, Vercel is untouched. Once a
token with Workers Scripts + Hyperdrive edit rights exists:

1. Create the Hyperdrive config, put its id in `wrangler.toml`.
2. `ADAPTER=cloudflare npm run build && npx wrangler deploy`.
3. Smoke-test `https://cloudhubv2-app.<subdomain>.workers.dev` with the checks
   above, then decide separately about the custom domain.
