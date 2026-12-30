# Addendum — 2026-12-30

Follow-up to `FINAL_REPORT.md` after the mobile pass on production
(`https://ch.4kun.top`).

## Fixed

| Symptom | Cause | Change |
| --- | --- | --- |
| CI `verify` red on `tests/activity.test.ts` while the suite was green locally | `activityFor` ended the 30d/90d window strictly before `now`, so a progress row stamped in the same millisecond as the render fell outside it | window end carries `SKEW_MS` (1 s) of slack; `previous` still stops at `from`. Regression test freezes `Date.now` to the row's own stamp and fails without the fix |
| Two definitions of "a window" in `activity.ts` | an unused `window(days)` helper | deleted |
| Phone fetched a portrait cover it never painted; desktop fetched the TMDB `original` beside the `w1280` | `/home` and `Hero.svelte` both emitted hero preloads, at different breakpoints | one preload, owned by `Hero.svelte` (`w780` < 1024, `w1280` above) |
| LCP landed at the end of the carousel's 700 ms fade | the cross-fade applied to the first backdrop too | the transition arms on the frame after mount |
| Shop chips clipped at 390 px | chip row and balance shared one line | chip row full width, balance on its own row |
| "Community" ellipsized in the dock at 390 px | label tracking | `letter-spacing: 0.02em` |
| Read More sat on top of the clamped text | button inside the clamp box | moved below the fade; limit 144 characters (six 24 px lines) |
| Lock icon rendered as tofu | emoji `🔒` without an emoji font | inline SVG |
| `/watch/<id>/<ep>` 404 | no route | load function redirects to `/watch/<id>?ep=<ep>` |

## Measured

Mobile Lighthouse on `/home`, simulated Slow 4G with 4x CPU, median of three
runs:

| Metric | Before | After |
| --- | --- | --- |
| Performance | 47 | 47 |
| FCP | 3.8 s | 2.7 s |
| LCP | 9.6 s | 6.4 s |
| TBT | 0.8 s | 1.0 s |
| CLS | 0.051 | 0.051 |

LCP and FCP improved; the score did not move because TBT dominates it. Run-to-run
variance on this profile is ±10 points, so single runs are not evidence.

## Known gaps (not fixed, and why)

- **Image formats.** AniList serves some covers as PNG — a 460 px card measured
  498 kB. `/cdn-cgi/image` returns 404 on this zone, so WebP/AVIF needs a paid
  Cloudflare Images plan or a WASM encoder in the Worker. We serve the source
  bytes and choose the rendition in `src/lib/img.ts`.
- **Total page weight** on `/home` is ~8.2 MB across 81 lazy cards; only the
  above-the-fold handful load before interaction, but the eager ones are the
  expensive ones.
- **TBT ~1 s.** Style/layout (1.8 s) plus script evaluation (2.1 s) on a 4x
  CPU throttle. The glass surfaces (`backdrop-filter`) and 81 SSR'd cards both
  contribute; cutting either would change the design.
- **CAPTCHA on `/auth/signup`.** Automated account creation stops at the human
  check, so the two real accounts (`J5rdyn`, `owner`) are the only ones, by
  design.
