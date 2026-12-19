# Visual regression suite

`e2e/visual.spec.ts` screenshots the live deployment at three viewports and
fails when a frame drifts or when a page stops carrying its content.

| Item | Value |
| --- | --- |
| Runner | Playwright 1.66 `@playwright/test` |
| Target | `BASE_URL` / `VISUAL_BASE_URL`, default `https://ch.4kun.top` |
| Viewports | 390x844, 768x1024, 1440x900 (one project each) |
| Routes | `/`, `/home`, `/watch/one-piece-xamk74`, `/leaderboard`, `/profile/preferences` |
| Baselines | `e2e/visual.spec.ts-snapshots/*.png`, 15 files, ~5 MB |

`/settings` does not exist: the nav's Settings entry points at
`/profile/preferences`, which is the page tested here.

## What each test asserts

Structure first, pixels second. Before the screenshot a test checks the HTTP
status (one quiet retry if a deploy answers 5xx), rejects a bot-challenge
title, asserts the route title, asserts one content landmark (hero CTA, hero
heading, episode rows, leaderboard, account form), checks the app shell on
signed-in routes, and fails on horizontal overflow at that width. Console and
page errors are collected and reported.

The watch route additionally reads `/api/v1/watch/one-piece-xamk74` and
requires `anime.dubbed === 1164` and 1164 dubbed rows, so a regression in the
dub availability fix fails CI without depending on any pixels.

## Why the frames are reproducible

* `page.clock.install()` freezes page time, so the hero stays on its first
  slide and relative timestamps stop re-rendering every few seconds.
* `settle()` waits for webfonts, a 5 s networkidle attempt, and `img.decode()`
  on every image inside the viewport (a bounded 6 s race). It never scrolls:
  feeds append as they scroll, so "scroll to the bottom" never terminates.
* Volatile regions are masked: `time` elements, `aria-live` regions, and on the
  watch route the whole `#player-wrapper` — playback depends on an upstream
  resolver that paints a poster, a spinner or an error card for the same build.
* Pixel budget is 2 % (`maxDiffPixelRatio`), which absorbs anti-aliasing and
  re-encoded cover art. A moved header, a collapsed grid or an overflowed page
  still fails.

## Running it

```bash
npm run test:e2e                    # compare against the baselines
npm run test:e2e:update             # rewrite the baselines
BASE_URL=http://localhost:12000 npm run test:e2e
npx playwright show-report
```

CI: `.github/workflows/visual.yml` runs the suite daily at 06:00 UTC and on
`workflow_dispatch` (optional `base_url`, optional `update_snapshots`), uploads
the report and any rewritten baselines as artifacts.
