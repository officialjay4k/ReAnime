# Header search bar — pill radius

Change: the header search trigger is a pill (`rounded-full` + a scoped
`.header-search` rule that pins `border-radius: 9999px` in the resting and
`:focus-visible` states, because the shared focus rule resets radius to 6px).
Behavior, the palette and the inner keycap badges are unchanged.

## Measurements (local build, both themes)

| Viewport | Radius (rest) | Radius (focus-visible) | Radius while palette open | Box with 12px radius | Box with pill |
|---|---|---|---|---|---|
| 768 | 9999px | 9999px | 9999px | 260×48 @ (216,12), header 73 | 260×48 @ (216,12), header 73 |
| 1440 | 9999px | 9999px | 9999px | 320×48 @ (174,16), header 81 | 320×48 @ (174,16), header 81 |
| 390 | bar hidden (`sm:flex`); mobile icon search button unchanged | — | — | — | — |

The identical boxes with the old `0.75rem` radius prove the change is
paint-only: no layout shift and the header height is unchanged. Opening the bar
still opens the existing palette (focus moves to its input) and the bar's own
radius stays 9999px.

Screenshots: `normal-1440-header-rest.jpg`, `xmas-768-header-focus.jpg`,
`normal-390-header-rest.jpg`.
