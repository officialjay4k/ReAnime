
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
