# Watch page latency

Measured against the live worker (`ch.4kun.top`) with `curl` and the Playwright
first-frame probe in `probe-frame.mjs`. Every number below is a real observation,
not a target. Timestamps are from the same evening, so the colo and the provider
weather are comparable.

## Where the time goes

| Stage                        | Observed    | Notes                                                         |
| ---------------------------- | ----------- | ------------------------------------------------------------- |
| Watch page TTFB (cold)       | 1.09–1.40 s | SSR plus the store read                                       |
| Watch page TTFB (warm)       | 0.35 s      | the floor when the isolate already holds the document         |
| `/api/v1/watch` TTFB         | 1.30–2.60 s | handler work inside it is only 0.19–0.38 s                    |
| — store hydration in handler | 0 ms        | already resolved at module scope, so the cost lands before it |
| — catalog lookup             | 0 ms        | in memory                                                     |
| — pin read                   | 0.19–0.38 s | Postgres, once per title/episode/audio                        |
| Master playlist via relay    | 0.16 s      | `cf-cache-status: HIT`                                        |
| Video playlist via relay     | 0.20 s      |                                                               |
| First 1.5 MB segment         | 0.38 s      | `immutable`, edge cached                                      |
| First frame (Playwright)     | 3.2–6.7 s   | dominated by client-side player start                         |

Two costs dominate, and neither is the provider scrape any more:

1. **Per-isolate store init, ~1 s.** A fresh isolate reads the 56 KB document
   from Postgres before any handler runs. The colo cache should absorb this, but
   sampled isolates reported `edge.hits: 0` with `sets` happening, so entries are
   written and then not matched. Warm isolates answer in 0.35 s, cold ones in
   1.2–1.4 s. This is the single largest server-side lever left.
2. **Client-side player start, ~2 s after DOM.** The player chunk, the master
   fetch, the media playlist, the AES key and the first segment are sequential
   dependencies. The relay itself is fast (all three hops are edge cached), so
   the remaining time is chunk download and hls.js warm-up.

## What the pins bought

Before the pin table, a cold resolve scraped the providers inline:

| Provider    | Cold resolve |
| ----------- | ------------ |
| mmani       | 4.76–6.19 s  |
| anikoto     | 4.49–14.46 s |
| animeheaven | 1.72–2.53 s  |
| anipm       | 2.11–4.17 s  |
| reanime     | 4.64–8.79 s  |

With a pin present the same title answers from Postgres in 0.19–0.38 s, and the
watch page renders the sub/dub and HD provider rows in the first paint because
`servers` is populated server-side. Pins are written by the detail page, by the
first watch request, and by the catalog sweep.

## The sweep

`scripts/warm-streams.mjs` walks the catalog through search, then resolves
episode 1 in both audio tracks for every title it finds. `.github/workflows/warm-streams.yml`
runs it every half hour with 16 workers and a 25 minute budget. Pins live for
60 minutes (`TTL_MINUTES` in `src/lib/server/resolve-cache.ts`), so a title is
refreshed twice per pin lifetime.

A full sweep of 800 titles takes longer than the 25 minute job budget, so a run
covers the alphabet from the start and later titles wait for the next run. The
remedy, when the sweep needs to be exhaustive, is an `--offset` that rotates the
slice between runs.

## Tried and reverted

Opening playback on the smallest rung (`abrEwmaDefaultEstimate: 1_800_000`)
did not produce a measurably earlier first frame in two probe runs and produced
two runs with no frame at all, so it was reverted in `145f744`. Speed changes
here are kept only when a probe shows the win.

## Open

- Make the document cache actually hit inside the worker (`edge.hits` stays 0).
- Prefetch the media playlist and the AES key from the watch page's head so the
  player's chain starts during JavaScript download.
- Rotate the warm slice so the whole catalog is covered inside one pin lifetime.
