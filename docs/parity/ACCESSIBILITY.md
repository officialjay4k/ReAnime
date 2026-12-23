## axe-core sweep (2026-12-16d, 26 routes × 1440/390, WCAG 2.0/2.1/2.2 A+AA)

`scripts/axe-audit.mjs` (`npm run a11y:sweep`) now runs both widths, adds the
WCAG 2.2 tags, covers 26 routes (signed in when an audit account exists, public
routes otherwise) and emulates a touch pointer at 390 so `pointer: coarse` styles
are actually exercised.

Result: **52 of 53 page-widths clean**; one accepted exception below.

Fixed in this pass:

| Page                               | Rule             | Cause                                                                   | Fix                                                                    |
| ---------------------------------- | ---------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `/community`                       | `color-contrast` | primary badge label 4.3:1, worse at the inactive tab's 75% opacity      | `.bg-primary.text-primary-foreground { color:#000 }`                   |
| `/login`, `/register`              | `target-size`    | password reveal was a 16×16 target                                      | 36px hit area, icon unchanged                                          |
| `/`                                | `color-contrast` | register-panel suggestion copy 4.46:1 and the "Cloudflare" label 4.05:1 | `text-zinc-500`→`text-zinc-400`, `opacity-60`→`opacity-80`             |
| `/watch`                           | `target-size`    | half-star zones are 10×20 at the 20px star size                         | star grows to 48px (24px per half-zone) everywhere; 44px tall on touch |
| `/watch` (390)                     | `target-size`    | relations counter 2.25:1                                                | `text-zinc-600`→`text-zinc-400`                                        |
| `/profile`, `/profile/preferences` | `color-contrast` | override label at `rgba(255,255,255,.45)`                               | `0.62`                                                                 |
| `/xp`                              | `color-contrast` | chart axis labels `#5b5f69` (3.1:1)                                     | `.xp-card .xp-gridline span`, `.xp-axis` → `#8b8f99`                   |
| `/schedule`                        | `color-contrast` | desktop episode label `#83838d` (4.47:1)                                | `#8b8b95`                                                              |

Two behaviour fixes fell out of the target-size work: the poster's decorative
hover scrim (`bg-black/60`) and the corner-action wrapper both swallowed clicks,
so the watchlist button was only reachable in its middle. Both are
`pointer-events-none` now, with the button itself `pointer-events-auto`.

**Accepted exception.** On `/search` at 390 the card corner action measures 28×28
(above the 24px AA minimum) but axe reports only 18px unobscured: the poster's own
clipping edge covers the rest. It is upstream's 28px control in a 60px poster;
growing it to 44 spills past the poster and lands under the next card's image
(tried, measured, reverted). The global 44px rule therefore exempts
`.group button[aria-label='Manage Watchlist']`.

## axe-core sweep (2026-12-18, WCAG 2.0/2.1 A+AA rulesets, 1440x900, signed in)

Pages with zero violations: `/`, `/guides`, `/watch2gether`, `/news`, `/schedule`,
`/search?q=one`, `/quests`.

Two were found and fixed:

| Page         | Rule                 | Impact   | Cause                                                       | Fix                                                                                                                           |
| ------------ | -------------------- | -------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/watch/:id` | `select-name`        | critical | episode range `<select>` had no accessible name             | `aria-label="Episode range"`                                                                                                  |
| `/community` | `nested-interactive` | serious  | composer pane was `role="button"` with a real button inside | pane is now a plain container; the avatar + "Create a post..." region is its own `<button>`, the image button stays a sibling |

The watch2gether filter row is also a real `tablist`/`tab` pair with `aria-selected` and
roving `tabindex` now, so screen readers announce the active filter.

## axe-core sweep (2026-12-16b, 11 pages, signed in, 1440x900)

Method: `scripts/axe-audit.mjs` drives Playwright, signs in through the public
API, visits each route and runs axe with the WCAG 2.0/2.1 A+AA tags.

Result after the fixes below: every page reports zero critical and zero serious
violations except `/schedule`, whose only remaining finding is a mid-animation
contrast sample (see the note at the end).

| Page                          | Rule                          | Impact   | Cause                                                                                                              | Fix                                                                                                              |
| ----------------------------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `/profile/preferences`        | `button-name`                 | critical | the three password reveal buttons had no name until first click                                                    | wiring sets `aria-label="Show password"` plus `aria-pressed` at mount, and flips both on toggle                  |
| `/profile/preferences`        | `label`                       | critical | the sync-percentage range input had no label                                                                       | `aria-label="Sync percentage"`                                                                                   |
| `/profile/preferences`, `/xp` | `document-title`              | serious  | two routes shipped no `<title>`                                                                                    | `Preferences - Re:ANIME`, `XP & Level - Re:ANIME`                                                                |
| `/watch/:id`                  | `aria-prohibited-attr`        | serious  | the player skin labels plain `div`/`i` controls                                                                    | those controls now carry `role="button"`, a tab stop and Enter/Space handling; duplicate icon labels are dropped |
| `/watch/:id`                  | `scrollable-region-focusable` | serious  | quality selector list scrolls with no tab stop                                                                     | the list gets `tabindex="0"`; a mutation observer covers menus built on open                                     |
| all pages                     | `label-content-name-mismatch` | serious  | poster links and the notifications bell carried an `aria-label` that omitted visible text (badges, episode counts) | poster links now take their name from their visible content; the bell's label includes the unread count          |

### `/schedule` contrast is an animation sample, not a colour problem

axe reports `color-contrast` on the timeline's episode captions, and the measured
colour changes every run (`#707079`, `#64646c`, `#515158`). Those are blends:
upstream's own keyframe fades each row in over one second from `opacity: 0`, so
any sample taken mid-fade sees a partially transparent caption over black. With
`prefers-reduced-motion: reduce` — which turns the animation off — the same page
reports zero violations (`scripts/axe-reduced.mjs`), and the settled colour
`#83838d` on black measures 4.9:1. The animation is kept because it is
upstream's motion, and the fix for anyone who needs stable contrast already
exists: the reduced-motion preference.

## Touch targets (2026-12-16, 390x844, signed in)

`scripts/touch-targets.mjs` measures every interactive element and groups the
undersized ones; `scripts/target-size-aa.mjs` applies WCAG 2.2 AA 2.5.8 with the
spacing exception (a target under 24x24 px passes only if no other target's
centre is within 24 px).

What the sweep found and what was done:

- Bar icons (search, bell, user menu, HUD menu) measure 36x36 and carousel
  arrows 28x28, which is upstream's sizing. Both now carry an inset
  `::after` pseudo-element that lifts the hit area to 44 px without moving a
  pixel of layout (`src/app.css`, `.carousel-arrow`).
- The XP chart's day columns were tab stops at 7 px wide. They are hover-only
  readouts, not controls, so the tab stop and its focus handlers are gone; the
  `role="img"` label still announces each day in browse mode.
- Result: across ten routes, no target is below 24 px _and_ crowded, so 2.5.8
  passes with the spacing exception. The 44 px figure in the harness brief is
  Apple's guidance and above WCAG AA; matching it everywhere would break the
  density upstream ships (footer link rows, vote buttons, toggles). Recorded as
  a deliberate parity choice.

## Cross-browser smoke (2026-12-16, chromium + firefox + webkit)

`scripts/cross-browser.mjs` signs in and loads seven routes per engine, logging
status, painted text length and console/page errors. Both non-Chromium engines need
their binaries: `npx playwright install firefox webkit`, and in this image webkit
additionally needs `npx playwright install-deps webkit` before it will launch.

| Engine   | Result                                                                       |
| -------- | ---------------------------------------------------------------------------- |
| chromium | 7/7 routes 200, no console errors                                            |
| firefox  | 7/7 routes 200, no console errors                                            |
| webkit   | 7/7 routes 200, one console line for AniList cover 404s on `/search` (below) |

Re-run 2026-12-23 on `7a2761b`: chromium and firefox are unchanged; webkit adds one
console line on `/search?q=naruto`, `Failed to load resource: 404`, for AniList
covers. The failing requests ask for `.../cover/large/<file>`; a few catalogue
covers exist only as `medium` (`medium/594.jpg` answers 200, `large/594.jpg`
answers 404, three times in a row from curl). `posterFallback` recovers by dropping
`srcset` and setting `medium`, and only hides the picture when that fails too, so
nothing looks broken.

What the two engines disagree about is only which candidate they pick: counting
requests rather than console lines, chromium asks for 30 AniList covers of which 30
are the `large` path and answers all of them fine, webkit asks for 42 `large` paths
and 12 of those land on the `medium`-only files. Both finish with 30 of 30 covers
decoded. The cost is a wasted request and a console line on the engine that picks the
larger candidate, not a missing picture.

One measured difference: on `/anime/:id` firefox reports less `innerText` than
chromium. The season deck carries `content-visibility: auto` (upstream's own
rule), and Firefox excludes skipped subtrees from `innerText` even after they
render. Screenshotting the deck in both engines shows the same cards, same text
and boxes within a scrollbar's width, so nothing is actually missing.

## Keyboard pass (2026-12-16)

`scripts/keyboard-pass.mjs` tabs through five routes and, at every stop, asks
whether the focused element (or the field wrapper it sits in) draws an outline
or a shadow. Before the fix nothing did: Tailwind's preflight leaves `:focus`
with `outline: 2px solid transparent` and a `--tw-ring-color` that nothing sets,
and the search page's own rules add `outline: none !important` at a specificity
a plain override cannot beat.

What changed (`src/app.css`):

- a `:focus-visible` rule on the accent colour (`#ef4444`, 2px, 2px offset) for
  links, buttons, `role="button"`, fields, `summary` and tab stops;
- the search page's fields cannot take an outline of their own, so the ring is
  drawn on the field wrapper with `:has(> input:focus-visible)`.

Result: five routes, 41 stops each, every stop with a visible ring.
`docs/parity/focus-ring-search-input.png` shows the search field ringed.

## Lighthouse mobile, and what it cost (2026-12-16)

`scripts/lighthouse-mobile.mjs` runs Lighthouse with mobile emulation;
`scripts/lcp-throttled.mjs` measures LCP directly under the same profile
(1.6 Mbps, 150 ms RTT, 4x CPU) so a carousel slide change is not mistaken for a
slow page.

The first run was bleak: **FCP 8.4 s, LCP 21.5 s, 3.2 MB** on `/home`. Three
causes, all fixed:

1. **Nothing was compressed.** `build/index.js` served the 470 kB document as
   470 kB. Cloudflare compresses in production; the local and audit servers did
   not, so every measurement taken against them measured the missing gzip.
   `server.js` now puts `sirv` (with the build's pre-compressed variants) in
   front of SvelteKit and runs the rest through `compression`. FCP 8.4 s → 2.6 s.
2. **Every card was a hero image.** 59 covers at `cover_image.large` (~180 kB
   each) with `loading="eager"` and `fetchpriority="high"`. Cards now carry
   `srcset` (`medium 230w`, `large 460w`, `extra_large 600w`) with `sizes`, and
   load lazily; the blurred flip backdrop and the 64 px row thumbnail use
   `medium`. 3.2 MB → 1.1 MB.
3. **The hero downloaded both breakpoints.** A `background-image` on a
   `display: none` element is still fetched, so a phone pulled the desktop
   `w1280` banner for all three warm slides. The layers now take their URL from
   a `--art` custom property that only the visible breakpoint applies.

| route                  | perf | a11y | best-practices | seo | FCP   | LCP   | CLS   |
| ---------------------- | ---- | ---- | -------------- | --- | ----- | ----- | ----- |
| `/home`                | 71   | 100  | 100            | 66  | 2.6 s | 6.1 s | 0.000 |
| `/search`              | 77   | 100  | 100            | 58  | 2.5 s | 4.8 s | 0.000 |
| `/anime/naruto-bjfend` | 76   | 100  | 100            | 66  | 2.6 s | 5.3 s | 0.000 |

`/home`'s LCP is the hero carousel: every slide that fades in is a new LCP
candidate, and Lighthouse keeps the last one. Paused, the same page settles at
~1.5 s (`scripts/lcp-throttled.mjs`). The autoplay is upstream's behaviour and
is kept.

SEO is capped on purpose: `app.html` ships `noindex, nofollow, noarchive`. A
rebuilt clone should not compete with the site it studies in search results.

## axe: measure the settled page

`scripts/axe-audit.mjs` was sampling entrance animations mid-fade and reading
`opacity: 0.3` text as 2:1 contrast. It now injects
`animation/transition: none; opacity: 1` before analysing, which is what a
reader actually sees. With that correction the eleven audited routes report
**zero** violations, critical or serious.

## Sweep hygiene: what the harness itself was breaking

Two failures during the 2026-12-16d sweep came from the audit, not the app, and
both are now guarded:

1. **A stale server served dead chunk hashes.** `pkill -f` matched the store
   path in a pattern, but that path lives in the _environment_, not the command
   line, so the old `node server.js` survived and kept answering with HTML from
   the previous build. The browser then asked for `start.h2YoRtbF.js`, which no
   longer existed, and the six-connection limit left every later navigation
   waiting on sockets that never closed — `/home` timed out at 25 s. Kill by PID
   from `/proc/<pid>/environ`, not by pattern, and restart both servers after
   every build.
2. **Aborting too much traffic distorted the page.** `**/api/v1/**stream**`
   looked like "kill the chat SSE", but it also matched the watch page's media
   and status streams; with those gone the rating widget rendered before its
   layout settled and axe measured 24 px targets on stars that are 44×48 px
   once the page is real. The abort is now `**/api/v1/chat/**` only.

The script also caps each navigation at 25 s and prints `goto:` when it gives up,
so one slow route can no longer consume a whole sweep.

### Empty states are audited too

The sweep now runs against a store with no rooms, no watchlist and no history,
which exercises the copy that only appears when a list is empty. That is how
`/watch2gether`'s "Rooms appear here as soon as somebody opens one." was caught
at `text-zinc-600` (2.9:1) and lifted to `text-zinc-400`.

Result: **51 of 52 route×width combinations clean**; the remaining one is
measured and explained below.

### The one remaining finding, measured

`/search?q=naruto` at 390 px reports one WCAG 2.2 `target-size` node: the
watchlist corner button on a poster card. axe's reason is not the button's size
— it is 28×28, above the 24 px floor — but `partiallyObscured`: _"smallest space
is 18px by 28px"_. Querying every element whose box intersects the button on the
live page names the two obscurers:

| element                             | overlap  | note                                   |
| ----------------------------------- | -------- | -------------------------------------- |
| play glyph, `size-12` at `scale-80` | 31×21 px | decorative; the whole card is the link |
| top meta row (`PG-13`, `border-r`)  | 27×10 px | badge strip across the poster top      |

At 390 px the search grid gives each poster 60×80 px. A 38 px play circle
centred in a 60 px poster leaves 11 px per side, so no corner of that poster can
hold an unobscured 24×24 target. Growing the button to 36 px changes nothing —
axe still reports 18 px of visible width, because the cover scales with the card,
not with the button (verified: `size-9` produced `18px by 36px`).

Three fixes were considered and rejected: hiding the play glyph on phones (a
visible parity loss for a decorative element), moving the control into the card
footer (it would be a second control on a flip interaction whose click handler
toggles flip _and_ navigation — real regression risk for one node), and widening
the phone grid to two columns (changes upstream's density). The action itself
stays reachable: the button is 28 px, and the same control exists at full size on
the detail page.

The sweep prints this node every run rather than suppressing it, so a _new_
finding on this route cannot hide behind the known one.

## Transport hardening (2026-12-16f)

Neither the origin nor production sent a single security header: no
`x-content-type-options`, no referrer policy, no framing policy, no HSTS. Every
response now passes through `harden()` in `src/lib/server/security-headers.ts`
before it leaves `handle`:

| header                                    | value                                           | why                                                  |
| ----------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| `x-content-type-options`                  | `nosniff`                                       | a JSON 404 must not be sniffed into HTML             |
| `referrer-policy`                         | `strict-origin-when-cross-origin`               | tokens live in query strings on reset links          |
| `x-frame-options` + CSP `frame-ancestors` | `SAMEORIGIN` / `'self'`                         | clickjacking                                         |
| `permissions-policy`                      | geolocation, mic, camera, payment, usb all `()` | nothing on the site asks for them                    |
| `strict-transport-security`               | `max-age=31536000` over TLS only                | a local `http://127.0.0.1` run must not pin the host |
| CSP                                       | `base-uri 'self'; object-src 'none'`            | `<base>` injection and plugin content                |

`script-src` is deliberately absent. Svelte's bootstrap is inline and playback
pulls media from provider hosts, so any script policy here would have to be
loosened until it protected nothing. The narrow directives are the ones that
cost nothing and close a real hole.

Verified: a header a route already set wins (the rule is set-if-absent), status,
status text and body survive the re-wrap, a 304 stays bodyless, and the chat
`text/event-stream` still streams — `curl -N` receives `event: online` and the
first `event: batch` with the headers attached, so the re-wrap did not buffer.
`tests/security-headers.test.ts` covers the first four; `audit-console` is clean
across 22 routes with the policy active.

## Touch layout bug found by the visual suite (2026-12-16h)

The 44 px touch-target rule for links used to set `display: inline-block`. This file is
unlayered and Tailwind's utilities live in `@layer utilities`, so the rule beat `.flex`
regardless of specificity. On any coarse pointer (every phone and tablet) that turned
flex CTAs into `inline-block`: the icon, being `display: block`, dropped onto its own
line and every hero button grew from 44 px to 62 px, shifting the page below it.

Fixed by splitting the rule: one unlayered rule for the 44 px minimum, and a second one
that changes `display` only for links that are not already `.flex` / `.inline-flex`, and
then to `inline-flex` so a leading icon keeps its row.

Measured with `isMobile: true, hasTouch: true` at 390 px:

|                     | before                        | after                   |
| ------------------- | ----------------------------- | ----------------------- |
| `/` hero CTA box    | 157 x 62 px, icon above label | 157 x 44 px, single row |
| `(pointer: coarse)` | matched                       | matched                 |

The visual suite compares against production, which still runs the older build, so its
failures stay until the next deploy; the local build renders the fixed row.

## Criticals cleared (2026-12-16i)

Axe on `/profile` and `/profile/preferences` reported two critical rules; both are fixed.

| rule          | nodes | cause                                                                                                                     | fix                                                                                                                                  |
| ------------- | ----- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `button-name` | 6     | the password reveal buttons are icon-only and had no name, and no handler either                                          | `aria-label` plus a `togglePw` handler that flips the field to text, then swaps the label to "Hide password" and sets `aria-pressed` |
| `image-alt`   | 2     | `alt={user.username}` drops the attribute when the user object has no name, so the logged-out avatar rendered with no alt | `alt={user.username                                                                                                                  |     | 'Your avatar'}` |

Verified by clicking the toggle twice on the running build: `password -> text -> password`,
with `aria-label` and `aria-pressed` following the state.

Remaining: `color-contrast`, 6 nodes on the same two pages.

- `.tier-btn.active` is an axe false positive. The active pill is an absolutely positioned
  sibling (`.tier-thumb`, `background: var(--primary)`) that axe cannot see while walking
  ancestors, so it measures dark green text against the dark track. Real background is lime.
- `.tier-btn:nth-child(4)` and the `AniList` label of `.sync-service-trigger` inherit
  `--foreground` at 30-55 % white in the guest view, about 2.3:1 on the dark track. That is
  upstream's muted styling, kept for parity and recorded here as a known deviation.

## 2026-12-16k — target-size root cause and the last contrast gaps

**Target-size on `/watch` at 390 (5 serious nodes) is fixed at the source.** The
blanket 2.5.8 rule in `app.css` gave every button `min-width: 44px !important`
under `pointer: coarse`. Two half-star zones share one 48 px star, so each grew
to 44 px and overlapped its sibling by 40 px; axe reported the covered left
zones as undersized. `.ar-zone` is now exempt from that rule and `.ar-star`
carries an explicit 48 px minimum, so a zone is 24x48 at rest — the 2.5.8 floor
— and clicking "Rate 6 out of 10" still persists `score=6`.

**Two earlier contrast fixes were partial:**

| route       | what was still failing                                                                         | fix                                                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/xp`       | `.xp-line-time`, `.xp-end` at `#5b5f69` (3.04:1); the earlier fix only covered the axis labels | `#767c88` (4.63:1), override kept in `app.css` so the vendored `XpPage.css` stays verbatim                                          |
| `/schedule` | inactive day tabs inherit `#737983` at `opacity:.85` (4.48:1)                                  | `.tab-btn[aria-selected='false'] .tab-day/.tab-date` → `#7d838d` at full opacity (5.15:1); the selected tab keeps upstream's colour |

**Audit caveat worth keeping in mind.** `scripts/axe-audit.mjs` injects
`animation: none; transition: none; opacity: 1` before sampling, which is right
for entrance fades but also hides contrast lost to a _static_ opacity. Both
fixes above were confirmed with a second, unforced run at 1.4 s and 3 s after
load, where the schedule rows are clean (the 2.9:1 and 1.8:1 readings at 600 ms
were mid-fade frames, not the settled page).

**Current state: `AUDIT_BASE=http://127.0.0.1:12000 node scripts/axe-audit.mjs`
signed in as the probe account reports `critical 0 serious 0 all 0` on all 52
route/viewport combinations** (26 routes x 1440 and 390, WCAG 2.0/2.1/2.2 A+AA
tags). No documented exceptions remain.
