# Streaming backend

The watch page needs a place to fetch an HLS ladder from. This repo now ships
two interchangeable edges that implement the same contract, plus a publisher and
two verifiers.

```
                      ┌────────────────────────────┐
  /watch/<slug>  ───▶ │ SvelteKit (app)            │
                      │  serversFor() → hlsUrl()   │
                      └────────────┬───────────────┘
                                   │ signed or plain URL
             ┌─────────────────────┴──────────────────────┐
             ▼                                            ▼
  ┌──────────────────────────┐              ┌──────────────────────────────┐
  │ Cloudflare Worker        │              │ /media/<key> (SvelteKit)     │
  │ workers/stream           │              │ src/routes/media/[...path]   │
  │  reads R2 `STREAMS`      │              │  reads STREAM_MEDIA_DIR      │
  └──────────────────────────┘              └──────────────────────────────┘
             ▲                                            ▲
             │ scripts/publish-stream.mjs                 │ static/streams or mounted disk
             └──────────── R2 bucket ────────────────────┘
```

Both edges serve the **same keys** (`hls/<title>/<episode>/…`) and the same
headers, so `STREAM_HLS_URL` can point at either one without changing the app.

## What an edge does

| Behaviour        | Detail                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| Methods          | `GET`, `HEAD`, `OPTIONS`; anything else is `405` with `Allow`.                                   |
| Byte ranges      | `bytes=a-b`, `bytes=a-`, `bytes=-n`; `206` + `Content-Range`; unsatisfiable → `416`.             |
| Revalidation     | `ETag` on every object; `If-None-Match` → `304`.                                                 |
| Cache lifetime   | playlists `30s` (stale-while-revalidate), captions `1h`, images `1d`, segments `1y immutable`.   |
| Content types    | `.m3u8`, `.ts`, `.m4s`, `.mp4`, `.m4a`, `.aac`, `.webm`, `.vtt`, `.srt`, images, `.json`.        |
| Path safety      | decoded, segment-checked, extension allow-list; `..`, `\`, NUL and unknown types → `404`.        |
| Master synthesis | a missing `<prefix>/master.m3u8` is built from `<rendition>/index.m3u8` folders or `index.json`. |
| Optional signing | `?e=<unix>&s=<hmac-sha256(key + "\n" + e)>`; playlists are re-signed as they are served.         |
| CORS             | worker: `ALLOWED_ORIGINS` allow-list, `Vary: Origin`; in-process route: `*` (media is public).   |
| Health           | worker `GET /health` → `{ ok, bucket, signed, sentinel }`; `503` when R2 is unbound.             |

### Signed URLs

Set `STREAM_SIGNING_SECRET` on the edge **and** in the app. `hlsUrl()` then signs
every edge URL it returns, and the edge re-signs the variant, segment and key
URIs inside each playlist, so a player never needs to know the secret. Links
expire after `STREAM_SIGNING_TTL` seconds (default 6 h).

## Endpoints

| Edge       | URL                | Notes                                     |
| ---------- | ------------------ | ----------------------------------------- |
| worker     | `GET /hls/<key>`   | `<key>` is the R2 object key              |
| worker     | `GET /<key>`       | same object, worker mounted at zone root  |
| worker     | `GET /health`      | bucket + signing probe                    |
| in-process | `GET /media/<key>` | `<key>` is relative to `STREAM_MEDIA_DIR` |

## Environment

| Variable                 | Where      | Default                            | Meaning                                                          |
| ------------------------ | ---------- | ---------------------------------- | ---------------------------------------------------------------- |
| `STREAM_HLS_URL`         | app        | `/streams/placeholder/master.m3u8` | Per-episode template with `{id}`, `{episode}`, `{ep}`, `{lang}`. |
| `STREAM_EDGE_URL`        | app        | –                                  | Edge origin, e.g. `https://stream.4kun.top`.                     |
| `STREAM_EDGE_KEY`        | app        | `hls/placeholder/master.m3u8`      | Key template used when only `STREAM_EDGE_URL` is set.            |
| `STREAM_SIGNING_SECRET`  | app + edge | –                                  | Enables signed media URLs.                                       |
| `STREAM_SIGNING_TTL`     | app        | `21600`                            | Signed URL lifetime, seconds.                                    |
| `STREAM_HLS_URL_HD1/HD2` | app        | –                                  | Per-server overrides for the two menu rows.                      |
| `STREAM_DEMO`            | app        | –                                  | `1` exposes the in-repo ladder on the watch page.                |
| `STREAM_MEDIA_DIR`       | app        | `static/streams`                   | Root for `/media/<key>`.                                         |
| `ALLOWED_ORIGINS`        | worker     | `*`                                | Comma-separated CORS allow-list.                                 |

## Publishing a ladder

```bash
# 1. synthesise a legal placeholder ladder (ffmpeg test pattern + tone)
node scripts/make-stream.mjs --seconds 60

# 2. upload it to R2 (SigV4, no SDK)
R2_ACCOUNT_ID=… R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… \
  node scripts/publish-stream.mjs static/streams/placeholder --prefix hls/placeholder --verify
```

An operator with their own media only has to upload `<prefix>/<rendition>/index.m3u8`
plus its segments; the edge synthesises the master. An optional
`<prefix>/index.json` (`{ "renditions": [{ "name", "width", "height", "bandwidth" }] }`)
overrides the derived ladder.

## Verifying

Playback only appears when the deployment has something it may serve: a
`media` row for the episode, a `STREAM_HLS_URL` template, or `STREAM_DEMO=1` for
the in-repo ladder. Otherwise the watch page shows the official-provider panel.

`wrangler dev` keeps R2 in `.wrangler/state`, which is git-ignored, so a fresh
clone has an empty bucket and every signed URL answers 404. Seed it from disk:

```bash
node scripts/seed-local-r2.mjs            # static/streams/placeholder → hls/placeholder
```

```bash
# edge contract (health, manifest, variant, segment, range, 304, preflight, 404)
node scripts/verify-stream.mjs http://127.0.0.1:8788 [--secret …]

# real playback in Chromium (duration, playhead, quality switch, episode switch)
STREAM_DEMO=1 node scripts/verify-playback.mjs http://localhost:12000 --edge http://127.0.0.1:8788

# unit tests for range parsing, manifests, signatures, delivery and media roots
npx vitest run tests/stream-worker.test.ts
```

## Deployment status

Local and production-build playback are verified (see
`docs/harness/PROGRESS.md`). The remote pieces could not be created from this
sandbox:

- The registered Cloudflare token answers `9109 Invalid access token` and the R2
  S3 keys answer `Unauthorized`, so neither `wrangler deploy` nor an R2 upload
  can run here.
- No Vercel token is present in the environment, so `vercel deploy` cannot run.

To finish the remote setup once credentials are valid:

```bash
cd workers/stream
npx wrangler r2 bucket create reanime-streams          # once
npx wrangler deploy                                    # publishes the edge
npx wrangler secret put STREAM_SIGNING_SECRET          # optional

cd ../..
R2_ACCOUNT_ID=… R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… \
  node scripts/publish-stream.mjs static/streams/placeholder --prefix hls/placeholder --verify

node scripts/verify-stream.mjs https://<worker-host> --secret "$STREAM_SIGNING_SECRET"
```

Then set `STREAM_EDGE_URL` (and `STREAM_SIGNING_SECRET` if used) on the app and
redeploy. Without any of that the app keeps playing the in-repo ladder, so a
fresh checkout never has a broken player.

## Episode resolver (Anivexa)

Every catalogue title plays through the Anivexa API
(<https://github.com/walterwhite-69/Anivexa-API>), which maps an AniList id to
provider episodes. Ours runs on Cloudflare Workers.

| Piece | Where |
| --- | --- |
| Resolver | `https://cloudhubv2-anivexa.REDACTED_EMAIL.workers.dev` (Worker `cloudhubv2-anivexa`) |
| AniList | `https://ch.4kun.top/api/anilist/*`, a pass-through on this deployment |
| Build | `node workers/resolver/prepare.mjs` then `scripts/deploy-resolver.sh` |

`ANIVEXA_API_URL` defaults to the Worker, so playback needs no configuration;
set it to override (a local `node server.js` on `:4000`, for example).

The Worker is rebuilt from upstream rather than vendored: `prepare.mjs` clones
`walterwhite-69/Anivexa-API`, patches it for the runtime, drops in
`wrangler.toml` and the stubs, and `scripts/deploy-resolver.sh` deploys it.
Anything built for streaming on Cloudflare is named `cloudhubv2-*`.

### Why the Worker talks to the app

AniList answers Cloudflare's shared egress with `403 You have been manually
blocked` but serves Vercel, so `core/anilist.js`, `core/mapper.js`,
`core/new-provider-utils.js` and `providers/animesalt.js` read
`ANILIST_API_URL` and `ANILIST_WEB_URL`, which the Worker sets to
`/api/anilist/graphql` and `/api/anilist/web`. That route only forwards to
`graphql.anilist.co` and `anilist.co`, caps bodies at 16 KB, and caches for five
minutes. Without it every provider fails with `No data found for AniList ID`.

### Runtime patches

`prepare.mjs` rewrites four things in the clone: `node:child_process` (curl
scraping in `providers/animedunya.js`), `node:vm` (the megaplay key extractor),
the disk-cache guard in `core/smartcache.js`, and the AniList base URLs above.
`undici` and `socks` are aliased to the no-op stubs in `workers/resolver/stubs`.

### Subtitles

Providers describe tracks differently: some send `format`, anikoto sends
`srclang` and a bare URL. `subtitleFormat()` takes the declared value, then the
URL extension, then WebVTT. Tracks are relayed through
`/api/v1/stream/subtitle` with the stream's referer signed into the URL, because
the subtitle hosts answer 403 to requests that do not look like the provider's
player (`megaplay.buzz` for anikoto).

### How an episode is resolved

1. `GET /api/v1/stream/resolve?anime=<slug>&ep=<n>&lang=<sub|dub>` looks the
   title up, then asks `GET <resolver>/watch/<provider>/<anilistId>/<lang>/<provider>-<ep>`
   for each provider in batches of four.
2. Every candidate is measured: the manifest has to decode, the first segment
   has to return bytes, and the playlist has to add up to a full episode. A
   teaser or a dead manifest is discarded.
3. The winner is cached for ten minutes and remembered per title, so the next
   episode starts with the provider that worked.
4. Sources come back as signed same-origin URLs (`/api/v1/stream/manifest`,
   `/segment`, `/key`, `/media`, `/subtitle`). The relay decodes FlixCloud's
   XOR'd manifests, unwraps PNG/WebP image segments, converts SRT/ASS subtitles
   to WebVTT and passes byte ranges through for MP4 sources.

Relay URLs are HMAC-signed (`STREAM_TOKEN_SECRET`, falling back to
`STREAM_SIGNING_SECRET` or `DATABASE_URL`), so the relay only fetches URLs this
server resolved — it is not an open proxy. Forged or edited tokens get `403`.

| Env | Default | Purpose |
| --- | --- | --- |
| `ANIVEXA_API_URL` | `https://cloudhubv2-anivexa.REDACTED_EMAIL.workers.dev` | Where the resolver listens |
| `STREAM_PROVIDERS` | all fourteen | Comma list, most reliable first |
| `STREAM_RESOLVE_BUDGET_MS` | `25000` | Give up after this long |
| `STREAM_PROVIDER_TIMEOUT_MS` | `12000` | Per provider request |
| `STREAM_TOKEN_SECRET` | derived | HMAC key for relay URLs |

## Scope

Two sources exist, in this order: media the operator uploaded (the Cloudflare
worker / `/media` ladder above), then the resolver. Neither is seeded — a fresh
deployment with no resolver configured shows the failure reason on the watch
page instead of a placeholder video.
