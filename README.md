# CloudHub rebuild

A faithful rebuild of [reanime.cz](https://reanime.cz) — an anime streaming site —
as a SvelteKit 2 / Svelte 5 application, with a local mirror of the site's JSON
API so every page has real data.

- Same stack as the original: SvelteKit (SSR) + Svelte 5 runes + Tailwind v4,
  built with `adapter-node`.
- Same routes, layout, spacing, type scale, motion and interactions.
- Same API surface (`/api/v1/*`): accounts, XP/levels, quests, daily claims,
  shop and cosmetics, comments, community, notifications, friends, messages,
  watch2gether, schedule, search, watch progress.
- Vendor stylesheets and brand assets are the originals served by the site
  (mirrored under `src/lib/vendor` and `static/`).

## Run it

```bash
npm install
npm run dev          # http://localhost:12000
```

Playback is served only from media this deployment owns. For a local player
without any media, set `STREAM_DEMO=1` and the in-repo ladder
(`static/streams/placeholder`, synthesised locally with ffmpeg) plays. See
[Streaming backend](#streaming-backend) to serve real episodes.

Demo account: **demo@reanime.local** / **demo1234**. Sign-up also works locally;
data is persisted to `data/runtime/db.json`. A fresh store starts empty: one
demo account, no posts, no history. Add accounts with
`npm run user <name> <email> <password>` (add `--admin` for an admin).

Playback in the live deployment is resolved per episode through the
operator-configured provider aggregator (`src/lib/server/anivexa.ts`,
`ANIVEXA_API_URL`): a shortlist of named providers is scraped on the
aggregator host under strict time budgets (`STREAM_PROVIDER_LIMIT`,
`STREAM_PROVIDER_TIMEOUT_MS`, `STREAM_RESOLVE_BUDGET_MS` in `wrangler.toml`),
and the resulting HLS is relayed same-origin through `/proxy/hls` and
`/proxy/segment` with short-lived signed tokens. It resolves only the
configured providers for a catalogue title/episode — it is not an open proxy
for arbitrary URLs. Operator-uploaded `media` rows and a self-served ladder
(`src/lib/server/streams.ts`, below) are supported as alternative sources.or a ladder you serve yourself (below).

```bash
npm run build && node build            # production (PORT=3000 by default)
npm run check                          # svelte-check (0 errors)
npm run lint                           # eslint + prettier config
npm test                               # vitest
```

Set `PORT`/`HOST` for `adapter-node`, and `REANIME_DATA_DIR` to move the JSON
store (defaults to `data/runtime`).

### Run it with Docker

```bash
cp .env.example .env      # set ORIGIN to the URL people will visit
docker compose up -d --build
```

`./data/runtime` is bind-mounted to `/data` in the container, so accounts and
everything else survive rebuilds. `ORIGIN` must match the public URL or the
session cookie and form actions will be rejected behind a proxy.

### Accounts without the signup form

```bash
npm run user -- --list
npm run user -- ana ana@example.com 'correct horse'
npm run user -- mod mod@example.com 'correct horse' --admin
```

### Backups

```bash
scripts/backup.sh          # writes backups/db-<utc>.json, keeps the last 30
```

The store is one JSON file, so a copy is a consistent snapshot. Restore by
putting the file back as `data/runtime/db.json`.

### Before real users

- Run **one** process. The store rewrites the whole file on every save; a second
  instance, or a crash mid-write, will lose or corrupt data.
- Keep `data/runtime` on a persistent disk. Do not deploy the Vercel build for
  anything you care about (`ADAPTER=vercel` writes to `/tmp`).
- There is no rate limiting on `/api/v1/auth/*` yet — put the site behind a
  proxy with a limit, or keep registration closed and create accounts with
  `npm run user`.
- Episode playback is served by the streaming backend in `workers/stream/`
  (Cloudflare Worker + R2) or `/media/*` (in-process). Both only serve media the
  operator supplies; this build does not proxy anyone else's streams. See
  [docs/STREAMING.md](docs/STREAMING.md).

## Streaming backend

`src/lib/server/streams.ts` turns an episode into a ladder URL. The ladder is
served by one of two interchangeable edges, both implementing byte ranges,
`ETag`/`304`, cache lifetimes, path safety, synthesised masters and optional
HMAC-signed URLs:

| Edge              | Code                          | Storage                                       |
| ----------------- | ----------------------------- | --------------------------------------------- |
| Cloudflare Worker | `workers/stream/src/`         | R2 bucket `reanime-streams`                   |
| In-process        | `src/routes/media/[...path]/` | `STREAM_MEDIA_DIR` (default `static/streams`) |

```bash
node scripts/make-stream.mjs                          # synthesise a placeholder ladder
node scripts/seed-local-r2.mjs                        # fill wrangler's local R2
node scripts/verify-stream.mjs http://127.0.0.1:8788  # edge contract
STREAM_DEMO=1 node scripts/verify-playback.mjs http://localhost:12000 --edge http://127.0.0.1:8788
```

Point the app at an edge with `STREAM_EDGE_URL` (plus `STREAM_SIGNING_SECRET`
for signed URLs), or at a per-episode template with
`STREAM_HLS_URL=https://stream.example/hls/{id}/{episode}/master.m3u8`.
`STREAM_DEMO=1` exposes the in-repo ladder so the player can be exercised
without media rows; without it the watch page shows the official-provider panel.
Full reference, publishing flow and deployment steps: [docs/STREAMING.md](docs/STREAMING.md).

## Layout of the repo

```
src/routes/            file-based routes (home, search, anime, watch, profile, …)
src/lib/components/    shell (Header, Sidebar, Footer, ChatDock), cards, rails
src/lib/server/        document store (db.ts, doc-store.ts), API router (api.ts), stream sources (streams.ts)
workers/stream/        Cloudflare Worker HLS edge (R2, ranges, signing)
src/lib/vendor/        stylesheets served by reanime.cz (verbatim)
static/                logo, hero art, fonts, icons, favicon
data/                  AniList-seeded catalogue snapshot; runtime store
docs/harness/          progress log, decisions, final report
docs/reanime-notes/    ENDPOINTS.md, ARCHITECTURE.md, COVERAGE.md
docs/parity/           side-by-side screenshots and known gaps
```

## Data

Catalogue data is seeded from AniList (same source the original uses) into
`data/catalog.json`; everything user-generated lives in the document store (Postgres via Hyperdrive in production, a JSON file locally — see `src/lib/server/doc-store.ts`) and is
mutated through the mirrored API. No third-party credentials are needed to run.

## Scope and ethics

This is a study rebuild. Playback sources are resolved per episode through the operator-configured
provider aggregator and relayed same-origin; the original site's signed
CDN URLs were deliberately not downloaded or copied. See `docs/harness/DECISIONS.md` for the reasoning and
`docs/reanime-notes/COVERAGE.md` for exactly what was and was not captured.

## Deployment

The live deployment is **Cloudflare Workers** at
`https://ch.4kun.top`,
built with `@sveltejs/adapter-cloudflare` (`npm run build:cf`,
config in `wrangler.toml`: Hyperdrive to Supabase Postgres, schema `reanime`).
CI (`.github/workflows/ci.yml`) verifies every
push to `main` and then deploys the Worker and proves the live site serves
that exact commit; `npm run deploy` runs the same build/deploy script by
hand. The custom domain is attached to the Worker from the Cloudflare
dashboard (see the note in `wrangler.toml`).

Production data lives in Postgres through the document store
(`src/lib/server/doc-store.ts`): accounts, sessions, comments, XP, shop and
watch progress are durable and shared across isolates. Locally the same
store falls back to a JSON file under `data/runtime`.

Serverless caveats worth knowing:

- The document is cached per isolate
  (`src/lib/server/db.ts`) and reconciled by version; keep `PG_POOL_MAX`
  small — the Supabase pooler counts connections per isolate.
- `src/routes/api/v1/chat/stream` is SSE and subject to Worker limits; chat
  degrades to the polling endpoints when the stream is cut.
- A twice-daily R2 snapshot of the store runs from
  `.github/workflows/store-backup.yml`.

For a long-lived Node server instead (keeps SSE and a writable disk), install
`@sveltejs/adapter-node`, swap the adapter in `svelte.config.js`, and run
`node build`.
