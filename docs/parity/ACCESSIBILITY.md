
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
