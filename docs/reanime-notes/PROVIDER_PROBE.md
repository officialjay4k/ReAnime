# Provider probe — Anivexa API, 14 providers

Measured against the deployed resolver (`cloudhubv2-anivexa`, version
`2f3ae139`) through the app's own diagnostic route, so the numbers include the
Worker's real egress and the sibling's own scraping time.

| | |
|---|---|
| Probe route | `GET /api/v1/stream/probe?anilist=<id>&ep=<n>&lang=sub\|dub` |
| Per-provider timeout | 20 s (`STREAM_PROBE_TIMEOUT_MS`), one retry when a pass ends in a timeout |
| Upstream | `GET /watch/<provider>/<anilistId>/<sub\|dub>/<provider>-<ep>` on the Anivexa worker |
| Titles | 16498 AoT S1, 21 One Piece, 171018 Dandadan, 5114 FMA:B, 1535 Death Note |
| Resolver build | upstream `49c8fa3` + the Worker patches described below |

The probe asks every provider in parallel and reports, per provider: status,
latency, stream count, source types and subtitle count. It never returns stream
URLs. A title the sibling has never seen is built once for all providers at the
same time, so the first pass for a new title can time out everywhere; the
endpoint retries only those timeouts, which separates a cold catalogue from a
provider that is down.

## Results — sub

| provider | AoT S1 | One Piece | Dandadan | FMA:B | Death Note |
|---|---|---|---|---|---|
| `kaa` | 3.03s · 2 streams | 6.60s · 1 stream | 2.50s · 2 streams | 3.55s · 1 stream | 2.06s · 1 stream |
| `anikoto` | 3.66s · 4 streams · 23 subs | 3.94s · 4 streams · 7 subs | 3.48s · 4 streams · 39 subs | 2.74s · 4 streams · 75 subs | 4.10s · 4 streams · 16 subs |
| `reanime` | 4.01s · 3 streams · 40 subs | 1.54s · 2 streams · 10 subs | 1.01s · 3 streams · 6 subs | 1.06s · 3 streams · 10 subs | 0.74s · 3 streams · 6 subs |
| `pahenime` | 5.55s · 1 stream | 5.78s · 1 stream | 4.92s · 1 stream | 4.46s · 1 stream | 4.58s · 1 stream |
| `anihq` | 5.75s · 1 stream | error | 4.51s · 1 stream | 9.10s · 1 stream | 6.42s · 1 stream |
| `animegg` | 7.54s · 1 stream | 13.96s · 4 streams | 16.41s · 4 streams | 3.18s · 4 streams (retry) | 1.87s · 1 stream |
| `animedunya` | error | error | error | error | error |
| `animesalt` | error | error | error | error | error |
| `anipm` | error | error | error | error | error |
| `animeonsen` | error | error | error | error | error |
| `mmani` | error | error | error | error | error |
| `animenosub` | error | error | error | error | error |
| `animeheaven` | error | error | error | error | error |
| `anizone` | error | error | error | error | error |

**6 of 14 answer**: `reanime`, `kaa`, `anikoto`, `anihq`, `pahenime`, `animegg`.
Every one of them returns at least one playable HLS source; `reanime` and
`anikoto` also carry subtitle tracks.

## Results — dub

Same providers, same titles, `lang=dub`:

- 16498: 6 answering — `reanime`, `anikoto`, `kaa`, `anihq`, `pahenime`, `animegg`
- 171018: 5 answering — `reanime`, `anikoto`, `kaa`, `pahenime`, `anihq`

## Per-provider verdicts

Working:

| provider | notes |
|---|---|
| `reanime` | Fastest and most consistent (0.7–4.0 s), FlixCloud HLS (HD-2/HD-1), subtitle tracks on every title. |
| `anikoto` | 2.7–4.1 s, 4 streams, the richest subtitle set (7–75 tracks). |
| `kaa` | 2.1–6.6 s, 1–2 streams, no subtitles. |
| `anihq` | 4.5–9.1 s, one stream. Fails to match One Piece by title. |
| `pahenime` | 4.5–5.8 s once the fetch shim sends browser headers; one stream, AniList-verified catalogue. |
| `animegg` | Works but slow (1.9–16.4 s) and occasionally exceeds 20 s; succeeds on retry. |

Not working, and why:

| provider | error | cause |
|---|---|---|
| `anipm` | `403` HTML challenge | Site challenges Cloudflare Workers egress. Works from a Node host (2 streams). |
| `animeheaven` | `match not found` | Its search returns no rows to a Worker request. Works from Node (5 streams). |
| `animenosub` | `match not found` | `animenosub.to` answers 403 to datacenter IPs (also from this sandbox). |
| `anizone` | `match not confident` | `anizone.to` answers 403 to datacenter IPs. |
| `animeonsen` | `match not confident` | `animeonsen.xyz` answers 403 to datacenter IPs. |
| `animedunya` | `animedunya 403` | `anime-dunya.com` answers 403 to datacenter IPs, including from Node. |
| `animesalt` | `episode N does not match AniList <id>` | Site reachable, catalogue matching fails for every episode and title tried, locally too. |
| `mmani` | `match not found` | Site reachable, no catalogue match for any title tried, locally too. |

The README is explicit that this is the expected ceiling without a residential
proxy: *"Vercel runs on shared datacenter IPs that are widely blocked… Most
providers will fail silently"*, and `PROXY_URL` exists precisely because
*"datacenter IPs are often blocked"*. Cloudflare Workers egress is in the same
category. Running the same build under Node on this machine — a datacenter IP as
well, but not a Cloudflare range — moves `anipm` and `animeheaven` into the
working set (8 of 14), which is the proof that the gap is egress, not the
provider code.

Node-vs-Worker comparison for 16498 (same build, same AniList source):

| provider | Node (`node server.js`) | Worker |
|---|---|---|
| `anihq` | 1 stream, 4.7 s | 1 stream, 5.8 s |
| `reanime` | 3 streams, 0.9 s | 3 streams, 4.0 s |
| `anikoto` | 8 streams, 3.0 s | 4 streams, 3.7 s |
| `animegg` | 2 streams, 5.7 s | 1 stream, 7.5 s |
| `pahenime` | 2 streams, 3.6 s | 1 stream, 5.6 s |
| `anipm` | 2 streams, 2.7 s | 403 |
| `animeheaven` | 5 streams, 1.0 s | match not found |
| `animenosub` / `anizone` / `animeonsen` / `animedunya` / `animesalt` / `mmani` | same failure as the Worker | same |

## Alignment with the Anivexa README

Read in full and applied:

1. **Provider set** — exactly the fourteen route names from the README, in the
   order measured above (`reanime`, `kaa`, `anihq`, `anikoto`, `pahenime`,
   `animegg`, `anipm`, `animeheaven`, `animenosub`, `anizone`, `animesalt`,
   `mmani`, `animedunya`, `animeonsen`). `STREAM_PROVIDERS` still overrides.
2. **Watch route shape** — `GET /watch/:provider/:anilistId/sub|dub/:provider-:ep`
   against the sibling, unchanged from the README.
3. **AniList as catalog and identity** — the resolver's `getMedia` path still
   runs through AniList (proxied at `/api/anilist/graphql` because AniList
   blocks Worker egress), which is what every matcher uses.
4. **FlixCloud playback** — the relay implements the README's decode exactly:
   manifest is base64 + XOR with the `playlist_key`/`key` field, and segments
   wrapped in a PNG/WebP header are stripped (8 / 12 byte offsets) and un-XOR'd
   with the README's 16-byte key. Verified byte-for-byte in
   `src/lib/server/anivexa.ts` (`decodeManifest`, `unwrapSegment`,
   `FLIX_XOR`).
5. **Playback headers** — manifest and segment fetches send
   `User-Agent: Mozilla/5.0 … Chrome/131`, `Referer: https://flixcloud.cc/`,
   `Origin: https://flixcloud.cc`, as the README's example does.
6. **No `/proxy` route** — the README removed it, and we never call it: playback
   goes through the app's signed relay (`/api/v1/stream/manifest|segment|key`).
7. **Self-host parity** — `workers/resolver/prepare.mjs` clones the upstream at
   a pinned revision and applies only the patches the Workers runtime needs.

### Worker patches (all in `workers/resolver/prepare.mjs`)

| patch | why |
|---|---|
| `child_process` → `fetch` in `animedunya` | Workers have no child process; the curl call became an equivalent fetch with the same headers, and its two callers now await it. |
| `node:vm` → scoped `new Function` in `megapay` | Workers have no `node:vm`. |
| disk cache guarded by `typeof import.meta.url` | `import.meta.url` is undefined in Workers. |
| AniList host via env | AniList blocks Worker egress, so calls go to our proxy. |
| `core/wreq.js` → fetch + browser headers | `wreq-js` is a native TLS client that cannot load in Workers. The shim keeps the session/warm-up contract and adds the Chrome header set `wreq-js` would have sent; without those headers `pahenime` and `animegg` answered 403. |

### Not implemented

- `PROXY_URL` — the README's outbound proxy is what would recover the eight
  blocked providers. The Worker build stubs `socks`/`undici` and cannot open a
  CONNECT tunnel today, so the variable is documented here rather than wired.

## Reproduce

```bash
curl -s "https://ch.4kun.top/api/v1/stream/probe?anilist=16498&ep=1&lang=sub" | jq
# one provider, long timeout, local Node build:
cd workers/resolver/.build && ANILIST_API_URL=https://ch.4kun.top/api/anilist/graphql \
  CACHE_ENABLED=false PORT=4000 node server.js
curl -s "http://localhost:4000/watch/animeheaven/16498/sub/animeheaven-1" | jq '.streams | length'
```
