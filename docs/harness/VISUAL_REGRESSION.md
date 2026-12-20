# Visual regression suite

`e2e/visual.spec.ts` screenshots the live deployment at three viewports and
fails when a frame drifts or when a page stops carrying its content.

| Item | Value |
| --- | --- |
| Runner | Playwright 1.66 `@playwright/test` |
| Target | `BASE_URL` / `VISUAL_BASE_URL`, default `https://ch.4kun.top` |
| Viewports | 390x844, 768x1024, 1440x900 (one project each) |
| Routes | `/`, `/home`, `/watch/one-piece-xamk74`, `/leaderboard`, `/profile/preferences`, `/search?q=one`, `/anime/one-piece-xamk74`, `/schedule`, `/news`, `/community` |
| Baselines | `e2e/visual.spec.ts-snapshots/*.png`, 30 files (10 routes × 3 viewports) |
| Gate | `.github/workflows/visual.yml` → `pull-request` job: builds the branch, serves it on `:12003`, runs the suite, blocks the merge on any drift |

`/settings` is an alias: it answers `308` to `/profile/preferences`, which is the
page tested here. The suite targets the deployment, so a local run diffs the
data-driven frames (`/watch` streams and poster, `/news` relative timestamps,
`/leaderboard` XP) rather than the layout; compare those against production.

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

## The merge gate

A visual suite that only runs nightly tells you about a regression a day late.
The workflow now has two jobs:

| Job | When | Target | Blocks |
| --- | --- | --- | --- |
| `screenshots` | daily 06:00 UTC, manual dispatch | the deployed site | nothing (it reports) |
| `pull-request` | every PR touching `src/`, `static/`, `e2e/`, `playwright.config.ts` or `package.json` | a local `ADAPTER=node` build of the branch | the merge |

The PR job builds the branch, starts `node server.js` on port 12003, waits for
`/api/v1/health`, runs the suite with `PLAYWRIGHT_JSON_OUTPUT_NAME=test-results/visual.json`,
then runs `scripts/visual-summary.mjs`. That script prints a table of every
frame that drifted — route, viewport, the pixel ratio and the path of the diff
image — appends it to the job summary and exits non-zero, so the check fails.

Approving a change means committing the new baselines in the same PR
(`npm run test:e2e:update`), so the new frames are reviewed alongside the code
that moved them, and the `visual-diff` artifact keeps expected/actual/diff for
review. Nothing silently rewrites a baseline.

### The gate was tested, not assumed

Appending `header{min-height:180px!important}` to the built stylesheet and
re-running the desktop home frame:

```
1 failed
  463740 pixels (ratio 0.36 of all image pixels) are different.
```

Restoring the stylesheet passes again. `scripts/visual-summary.mjs` was checked
against a synthetic report with a 0.36 ratio: it prints the table, names the
diff image and exits 1.

## Baselines

The 30 frames were generated from a local `ADAPTER=node` build against the real
database, which is the same thing the PR job builds. They are therefore
comparable to a PR run; the nightly job compares the same frames against
production and may report data drift on pages whose content changes (a new
episode row, a new post), which is why the nightly job reports rather than
blocks.
