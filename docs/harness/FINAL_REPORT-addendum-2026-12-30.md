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

## Later the same day

| Symptom | Cause | Change |
| --- | --- | --- |
| A signed-out `/home` logged a 401 for `/api/v1/watchlist` | the guest probe only blocks once the shell has answered, and a poster card mounted during hydration fetched before that | `AnimeCard` and `AnimeRating` wait for `session.ready`; a guest no longer sends a request the client knows cannot succeed |
| The schedule drew the same episode two or three times | the feed carries one row per audio track (`raw`/`sub`/`dub`), a minute apart, and only `raw` was being folded away | cards are keyed by anime and episode, carry the tracks that air, take the earliest time; the Dub badge follows the merged tracks (`src/routes/schedule/+page.svelte`) |
| The mobile hamburger was hard to see over bright artwork | side gradients fade out at the top of the page | permanent soft top scrim behind the header (`src/app.css`) |
| An invisible 44 px `/home` link sat beside the logo | both logo anchors shipped, only the `<picture>` was hidden | `.logo-anchor-plain` / `.logo-anchor-xmas` gating rules |

### Cross-browser smoke

`scripts/cross-browser.mjs` loads `/`, `/home`, `/search?q=naruto`,
`/anime/naruto-bjfend`, `/watch/naruto-bjfend`, `/community`, `/schedule` in each
engine and reports status, painted text and console errors.

| Engine | Result |
| --- | --- |
| Chromium | 7/7 `200`, content painted, no page errors (the watchlist 401 above was the only console line, now gone) |
| Firefox | 7/7 `200`, content painted, no page errors |
| WebKit | **UNTESTED** — the container lacks the GTK/MediaKit libraries WebKit needs (`libmanette`, `libenchant`, `libGLESv2`, `libx264`, …) and `playwright install-deps` cannot install them without root |

Safari is therefore untested, not known-good. The layouts use no
Chromium-only CSS; the one engine-sensitive surface is `backdrop-filter`, which
Safari has supported since 9 with `-webkit-` prefixes already emitted by the
build.

### Lighthouse, mobile, `/home`

| Run | Perf | A11y | Best practices | SEO | FCP | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| before the guest-request fix | 45 | 100 | 96 | 100 | 2.9 s | 14.6 s | 730 ms | 0.051 |
| after warming two backdrops | 45 | 100 | 96 | 100 | 2.9 s | 15.0 s | 790 ms | 0.051 |

Accessibility and SEO are perfect; best practices loses four points to one console
line, a 401 from the session probe, which is the reference's own pattern for
asking "is anyone signed in" (`GET /api/v1/user` → 401 for a guest). Making that
endpoint answer 200 with a null user would buy the four points and break parity,
so it stays.

**LCP is structural, not a bug.** The hero is a full-bleed carousel that turns
itself every seven seconds, and each new backdrop becomes the largest paint, so
LCP lands wherever the third backdrop finishes — 15 s on a 4x-throttled profile,
whatever the first slide does. Warming the next two backdrops at low priority
(they are fetched from cache by the time the crossfade starts) did not move the
metric because the paint is gated by the turn, not by the fetch. The only ways
to move it are to stop the carousel or to shrink the hero, both of which change
the reference's design. TBT ~0.7 s and CLS 0.051 are unchanged.

### axe sweep, 51 public routes at 1440 and 390

0 critical, 0 serious, 0 moderate after the last fix. The one finding on the
previous sweep was on `/watch/<id>`: the rating widget's half-star buttons were
12 px wide on a fine pointer, because the 44 px touch rule in `app.css`
deliberately exempts `.ar-zone` (two zones share a 24 px star, and a 44 px box
would make neighbours overlap). The star box is 48 px on every pointer now, the
painted star stays 24 px and is centred, and each zone measures 24x48 — measured
on the live page, not inferred.
