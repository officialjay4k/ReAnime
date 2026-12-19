# Dub availability data

Status: fixed and verified 2026-12-16.

## The report

`GET /api/v1/watch/one-piece-xamk74` answered `anime.dubbed: 0` and `0/1180` episodes
with `dub: true`, while the resolver was already handing out anikoto dub streams for
that show. Every other consumer inherited the same zeros.

## Where the truth lives

Two captures already hold the real numbers, both of which the app was discarding:

| Capture | Field | One Piece |
| --- | --- | --- |
| `data/search-catalog.json` (21 266 rows) | `anime.dubbed` | 1 164 |
| `data/anime-detail.json.gz` (273 titles) | `anime.dubbed` | 1 164 |
| `data/episodes-full.json.gz` (209 titles, 7 006 rows) | per-episode `dubbed` / `subbed` | rows 1–1 164 true, 1 165–1 180 false |

Cross-check against the source the streams come from: anikoto's episode list marks each
row with `data-dub`, and the resolver exposes that split as
`GET {ANIVEXA}/episodes/anikoto/21` → `anikoto.episodes.dub` (1 164 rows) and
`.sub` (1 180 rows). The captures agree with it exactly.

## The four bugs

1. `anime-detail.ts` — `sanitise()` forced `dubbed: 0` on every detail payload
   ("we serve no dub audio"). Comment and behaviour were stale: dubs are served.
2. `api.ts` — `watchData` clamped the counter with
   `Math.min(dubbed, card.episodes || 0)`. An airing show reports `episodes: 0`, so a
   real 1 164 became 0. The clamp is gone; the counter is now
   `eps.filter(e => e.dub).length`, so it always matches the badges below it.
3. `store.ts` — `episodesFor()` derived `dub` as `number <= dubbed` and ignored the
   captured per-episode flag, then invented `number <= 60% of total` for titles with no
   captured list. It now uses the captured flag when present, and the catalogue counter
   otherwise; nothing is invented.
4. Cards — `cardShape()` (`api.ts`) and the home card (`home.ts`) hard-coded
   `dubbed: 0`, and `catalog()` read counters from the curated 292-row home snapshot,
   which predates the full catalogue (One Piece: 324 there). `catalog()` now takes the
   fresher counters from `search-catalog` via `countersFor()`.

The AniList fallback (`anime-resolve.ts`) and the watch2gether room card (`w2g.ts`)
also stopped answering `0` / `false` regardless of the title.

## Verification

```
$ curl -s localhost:12001/api/v1/watch/one-piece-xamk74 | jq '{sub:.anime.subbed,dub:.anime.dubbed}'
{ "sub": 1180, "dub": 1164 }

episodes: 1180 rows, 1164 with dub:true
ep 1 true · ep 1163 true · 1164 true · 1165 false · 1180 false
```

The server-rendered watch page shows the same number in the header badge (`DUB 1164`).

Tests: `tests/dub-flags.test.ts` pins the four behaviours (detail counter kept, card
counter from the full catalogue, per-episode flags from the capture, flags not erased by
a zero counter). Suite: 101 passing.

Re-verifying later: the anikoto split is the reference —
`GET {ANIVEXA}/episodes/anikoto/<anilistId>`; `dub.length` is the counter and the
`number`s are the flags.
