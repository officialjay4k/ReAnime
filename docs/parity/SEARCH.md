
## Chips / empty state / counter — 2026-12-21

| item | reference | ours | note |
|------|-----------|------|------|
| chip row class | `mb-3 flex flex-wrap gap-2` | same | |
| chip text | `Action ×` (text glyph) | same | was an svg + tooltip |
| chip box | 28 px, `4px 14px`, r 6, #000, border `rgba(255,255,255,.15)` | same | |
| exclude chip | `rgb(248,113,113)` + line-through, label `− Action ×` | same | |
| clear-all | absent | trash chip | deliberate, see DECISIONS |
| empty heading | "No Results Found" | same | was "No matches" |
| empty body | "We couldn't find any anime that matches your current filters." | same | |
| reset button | 36 px, `8px 16px`, r 10.08 px | 36 px, `8px 16px`, r 12 px | radius scale differs |
| counter tween | ≈604 ms, linear | 600 ms, linear | was 900 ms easeOut |
| total (default) | 21,274 | 21,266 | catalogue drift |
| `Genre=Action` | 5,773 | 5,767 | catalogue drift |
| `Action + TV` | 1,954 | 1,952 | catalogue drift |
| `Action` excluded | 15,501 | 15,499 | catalogue drift |
| `Staff=John Ledford` | 517 | 149 | harvest still widening |

### Radius ladder — 2026-12-21

Measured on `reanime.cz/` by reading `border-radius` off one element per class:

| class | reference | ours before | ours now |
|-------|-----------|-------------|----------|
| `rounded` | 4 px | 4 px | 4 px |
| `rounded-lg` | 7.2 px | 8 px | 7.2 px |
| `rounded-xl` | 10.08 px | 12 px | 10.08 px |
| `rounded-2xl` | 12.96 px | 16 px | 12.96 px |
| `rounded-3xl` | 15.84 px | 24 px | 15.84 px |

`--radius` is `.45rem` on the reference and the steps are x1, x1.4, x1.8, x2.2.
`src/lib/styles/radius.css` had stock Tailwind steps, so every card, dropdown and
button was rounder than the site; the file now carries the measured ladder and
`tests/radius-ladder.test.ts` guards it.

### Mobile (390, touch) — 2026-12-21

The filter strip above the results carries `Select Genres`, `Select Tags`,
`Any year`, `Any Status`, `Any Format` and the `Apply / Reset / Expand` row, as the
reference does. With `Genres=Action` selected there, the chip row is the same
`div.mb-3.flex.flex-wrap.gap-2` with one `button.chip` reading `Action ×` at x=16,
78 px wide, and the counter still reads 5,767. The chip is 44 px tall under
`(pointer: coarse)` because of the touch-target rule in `app.css`; the reference
draws 28 px there too.
