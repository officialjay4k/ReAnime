
## axe-core sweep (2026-12-18, WCAG 2.0/2.1 A+AA rulesets, 1440x900, signed in)

Pages with zero violations: `/`, `/guides`, `/watch2gether`, `/news`, `/schedule`,
`/search?q=one`, `/quests`.

Two were found and fixed:

| Page | Rule | Impact | Cause | Fix |
|------|------|--------|-------|-----|
| `/watch/:id` | `select-name` | critical | episode range `<select>` had no accessible name | `aria-label="Episode range"` |
| `/community` | `nested-interactive` | serious | composer pane was `role="button"` with a real button inside | pane is now a plain container; the avatar + "Create a post..." region is its own `<button>`, the image button stays a sibling |

The watch2gether filter row is also a real `tablist`/`tab` pair with `aria-selected` and
roving `tabindex` now, so screen readers announce the active filter.

## axe-core sweep (2026-12-16b, 11 pages, signed in, 1440x900)

Method: `scripts/axe-audit.mjs` drives Playwright, signs in through the public
API, visits each route and runs axe with the WCAG 2.0/2.1 A+AA tags.

Result after the fixes below: every page reports zero critical and zero serious
violations except `/schedule`, whose only remaining finding is a mid-animation
contrast sample (see the note at the end).

| Page | Rule | Impact | Cause | Fix |
|------|------|--------|-------|-----|
| `/profile/preferences` | `button-name` | critical | the three password reveal buttons had no name until first click | wiring sets `aria-label="Show password"` plus `aria-pressed` at mount, and flips both on toggle |
| `/profile/preferences` | `label` | critical | the sync-percentage range input had no label | `aria-label="Sync percentage"` |
| `/profile/preferences`, `/xp` | `document-title` | serious | two routes shipped no `<title>` | `Preferences - Re:ANIME`, `XP & Level - Re:ANIME` |
| `/watch/:id` | `aria-prohibited-attr` | serious | the player skin labels plain `div`/`i` controls | those controls now carry `role="button"`, a tab stop and Enter/Space handling; duplicate icon labels are dropped |
| `/watch/:id` | `scrollable-region-focusable` | serious | quality selector list scrolls with no tab stop | the list gets `tabindex="0"`; a mutation observer covers menus built on open |
| all pages | `label-content-name-mismatch` | serious | poster links and the notifications bell carried an `aria-label` that omitted visible text (badges, episode counts) | poster links now take their name from their visible content; the bell's label includes the unread count |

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
- Result: across ten routes, no target is below 24 px *and* crowded, so 2.5.8
  passes with the spacing exception. The 44 px figure in the harness brief is
  Apple's guidance and above WCAG AA; matching it everywhere would break the
  density upstream ships (footer link rows, vote buttons, toggles). Recorded as
  a deliberate parity choice.

## Cross-browser smoke (2026-12-16, chromium + firefox + webkit)

`scripts/cross-browser.mjs` signs in and loads seven routes per engine, logging
status, painted text length and console/page errors.

| Engine | Result |
|--------|--------|
| chromium | 7/7 routes 200, no console errors |
| firefox | 7/7 routes 200, no console errors |
| webkit | 7/7 routes 200, no console errors |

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
