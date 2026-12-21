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

## Second pass: first frame

The first pass left the first frame at 3.0–5.0 s. Four changes moved it:

1. **Pins live a day, not an hour** (`TTL_MINUTES` 1440, `EDGE_TTL` 600). The
   sweep cannot actually run every twenty minutes, so hour-long pins left most of
   the catalog cold and every viewer paid a resolve.
2. **The pin read starts before the store load.** The pin table is independent of
   the document, so the two now share one Postgres handshake instead of paying it
   twice in series, and the deadline grew to two seconds so a cold colo still puts
   servers in the first paint.
3. **The playlist chain is walked at parse time.** The document already preloaded
   the master; an inline script in the head now follows it through the first
   variant's media playlist to its AES key and opening fragment. The player's own
   requests for those hit the HTTP cache instead of the network.
4. **The player libraries load with the chunk.** React, react-dom and the player
   were fetched in series after hydration; they now start when the chunk is
   evaluated and the stylesheets load beside them.

Twelve probe runs on one title, both audio tracks, cold browser context each:

| run | first frame | TTFB    | DOM     |
| --- | ----------- | ------- | ------- |
| 1   | 1122 ms     | 94 ms   | 366 ms  |
| 2   | 1154 ms     | 179 ms  | 338 ms  |
| 3   | 1211 ms     | 158 ms  | 318 ms  |
| 4   | 1238 ms     | 165 ms  | 349 ms  |
| 5   | 1385 ms     | 219 ms  | 598 ms  |
| 6   | 1411 ms     | 256 ms  | 532 ms  |
| 7   | 1823 ms     | 219 ms  | 464 ms  |
| 8   | 1878 ms     | 801 ms  | 1156 ms |
| 9   | 1879 ms     | 306 ms  | 760 ms  |
| 10  | 1900 ms     | 211 ms  | 514 ms  |
| 11  | 2757 ms     | 1157 ms | 1342 ms |
| 12  | 3122 ms     | 1798 ms | 2325 ms |

Median 1.6 s, ten of twelve under two seconds, floor 1.1 s.

**The floor.** 1.1–1.2 s is what a warm isolate gives: 0.1–0.3 s to first byte,
then about 0.8 s of player work. The runs that miss two seconds are the ones
where first byte is 0.8–1.8 s because the isolate is cold and reads the 56 KB
document from Postgres. Nothing in the player explains them, and no client-side
work can hide a first byte that arrives at 1.8 s.

**What is left.** Skipping the document read for anonymous watch requests would
take the cold path to roughly 0.3 s of first byte, but the page renders settings,
progress and the watching count from that document, and an empty store falls back
to a filesystem/seed read. That is a real change to the request path, not a
tuning knob, so it needs its own pass with the anonymous and signed-in states
checked side by side.

## Warm and cold titles

The first frame now splits cleanly on whether a pin exists.

| Title state | First frame | What happens                                                          |
| ----------- | ----------- | --------------------------------------------------------------------- |
| pinned      | 1.1–1.5 s   | servers in the document, master preloaded, chain walked at parse time |
| unpinned    | 1.9–3.9 s   | the page falls back to a client resolve, which waits on the provider  |

The pinned path meets the two-second target. The unpinned one cannot: the
provider scrape is between the viewer and the first frame, and no client-side
work removes it. The remedy is coverage, not tuning — a pin now lasts a day, so a
sweep that finishes the catalog keeps it pinned all day.

The pin deadline is 900 ms. A pin that exists answers in 200–400 ms; the only
reads that ever reached a longer deadline were titles with no pin, where waiting
longer delayed the fallback without changing its outcome.
