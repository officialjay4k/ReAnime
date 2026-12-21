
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

### Whole-catalogue staff credits (2026-12-21)

The staff filter used to match about half of what the reference matches: John Ledford
248 against the reference's 517. Two mistakes in the harvest caused it, and both were
in the AniList query rather than in the filter.

1. `perPage: 50` on the nested `staff`/`characters` connections. AniList caps those
   connections at 25 rows and answers without complaint, so only each title's first
   page was ever stored. A deeper pagination loop looked like the fix, but the sizes
   did not add up (a first page of 25 does not grow to 517 by paging a second page).
2. `sort: RELEVANCE`. The reference stores AniList's *default* order: its own payload
   for Akame ga Kill begins `Hozumi Gouda, Taku Iwasaki, Masahiro Gotou, Makoto Uezu,
   John Ledford`, which is exactly what an unsorted `staff(perPage: 25)` returns;
   sorting by relevance pushed the dub producer to slot 25+ and out of the index.

`scripts/harvest-people-full.py` now takes one unsorted page per title (25 staff, 25
cast, every studio) plus AniList's `name.alternative` list, because the site indexes
people under the name it first ingested: the man credited as "Justin Cook" everywhere
on the reference is "Justin Ryan Cook" on AniList today, and without the alias his
count stayed at 26 against the reference's 355.

Measured on the rebuilt blob (`data/people-membership.json.gz`, 1.9 MB gzip over 19,380
titles, 43,545 staff names, 99,527 cast names, 2,331 studios):

| staff | reference | ours |
| --- | --- | --- |
| John Ledford | 517 | 519 |
| Justin Cook | 355 | 359 |
| Colleen Clinkenbeard | 52 | 53 |
| Youta Tsuruoka | 301 | 302 |

The remaining difference is one to four titles per name: our catalogue holds a few
titles the reference does not, so a name can pick up a credit there. `?staff=Justin+Cook`
together with `?staff=Youta+Tsuruoka` answers 0 on both sites.
