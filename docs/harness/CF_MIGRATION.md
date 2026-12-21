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

## Workers fixes found by running the preview (2026-12-19)

| Symptom | Cause | Fix |
| --- | --- | --- |
| `/vendor.css` arrived as gzip bytes with `content-type: text/css` and no `content-encoding`, so every page rendered unstyled | the route gzipped with `node:zlib` and set the header itself; the runtime dropped the header, and the CDN cached the gzip body under an immutable URL | serve the raw bytes and let the edge compress; the link in `app.html` now carries a content hash (`/vendor.css?v=<sha>`) so the poisoned cache entry is never requested again |
| `/api/v1/health` reported `users: 0` on the Worker while the live site had 2 | `SCHEMA` defaulted to `reanime`; the real document lives in `cloudhub` | `PG_SCHEMA = "cloudhub"` in `[vars]`, plus `setSchema()` from `platform.env` because Workers hand bindings to the request, not the module |
| a signup persisted (version 454, 3 users) but later requests kept returning 2 | `refreshStore()` bailed out while `dirty`, and inline mode left `dirty` set, so an isolate never picked up a newer version | inline mode now always checks the version and merges when it has unsaved changes |
| `/api/v1/news` answered `{data: []}` | the feed refresh was raced against a 2.5 s timer and the request's I/O was cancelled with it | the refresh promise is handed to `ctx.waitUntil`, and the wait is 8 s |

Verification used, in order: `curl` magic-byte check on `vendor.css` (`@layer`, not
`1f8b`), byte-for-byte compare with `ch.4kun.top/vendor.css` (898,883 bytes), headless
Chromium render of `/home`, `/watch/...`, `/news` at 1440 and `/home` at 390 (4,341 CSS
rules, `Inter Variable`, black body, screenshots in `docs/parity/cf-*.png`), and a live
signup/delete round trip (2 → 3 → 2 users).

### The bare `/vendor.css` path is a poisoned edge cache entry

The first broken deploy answered `/vendor.css` with a year-long `immutable` cache
header, so Cloudflare stored the gzip body under that exact URL. The origin now serves
plain CSS, but `curl https://cloudhubv2-app.REDACTED_EMAIL.workers.dev/vendor.css` still
returns `cf-cache-status: HIT`, `age: 1200+`, `1f8b` — the stored copy, not our code.
There is no purge API for `*.workers.dev`, so the path is moved instead:
`/assets/vendor.css` is a fresh URL, and the old path answers `301` to it for any
document still holding the old link. `ch.4kun.top` has its own empty cache, so the
stale entry cannot follow the cutover.

## Streaming on the Worker (2026-12-19)

Two Workers-specific faults, both now fixed and verified by playing a video:

| Symptom | Cause | Fix |
| --- | --- | --- |
| `/api/v1/stream/resolve` → "No episode resolver is configured" | `process.env` is empty at module scope on Workers, and a Worker cannot subrequest another Worker's `*.workers.dev` hostname (Cloudflare answers 1042, same zone) | `ANIVEXA_API_URL` in `[vars]` plus a `[[services]]` binding (`ANIVEXA` → `cloudhubv2-anivexa`); `anivexa.ts` takes the origin and a `fetch` from the request and falls back to global `fetch` off Workers |
| manifest/segment requests → 403 "Bad stream token" | relay URLs are HMAC-signed with `STREAM_TOKEN_SECRET`, falling back to `DATABASE_URL`, which the Worker does not set — so each isolate signed with its own random key and verification never matched | `STREAM_TOKEN_SECRET` uploaded as a Worker secret (not in the repo) and handed to the module per request |
| the up-probe reported a cold resolver as down for a minute | 2.5 s timeout, 60 s cache of the failure | 8 s probe, 10 s cache when down |

Evidence: `/api/v1/stream/resolve?anime=attack-on-titan-p9y2p9&ep=1&lang=sub` → 200,
provider `anikoto`, 4 servers; the relayed master playlist → 200 `#EXTM3U` with a
1080p variant; Chromium on `/watch/...` → `readyState 4`, `currentTime 95.35`,
`1920x1080`, `buffered 175.9`, manifest/segment/subtitle all 200
(`docs/parity/cf-watch-playing.png`).
