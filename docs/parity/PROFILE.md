# Public profile — parity record

Reference: `https://reanime.cz/@itzjay4kTV` (signed in, throwaway account).
Ours: `https://ch.4kun.top/@J5rdyn` (public, real account, one real watchlist row).

Screenshots: `docs/reanime-notes/profile-1440.png`, `profile-390.png`,
`profile-xmas-1440.png`, `profile-statscard.png` (reference) and
`docs/parity/ours-profile-1440.png`, `ours-profile-390.png`, `ours-statscard.png` (ours).

## Matched in this pass

| Piece | Reference | Before | Now |
|---|---|---|---|
| Banner height | 208 / 256 / 320 / 384px by breakpoint | flat 330px | same breakpoints |
| Banner light | two blurred radial fields (primary left, indigo→violet right), faint grid, vignette | star dots + flat fade | light fields + 48px grid + vignette |
| Avatar | 96 / 112 / 144px, 4px #070707 ring | 112px flat | responsive, ring |
| Level badge | hexagon svg 36×42, silver gradient, cyan stroke, LV over number | 28px rounded pill | hexagon crest, hover scale 1.03 |
| Stats row | 3 columns: Completed / Watching / Planning | 5 columns (added Episode, Day) | 3 columns |
| Watchlist header | title left, count right | count inline after title | title left, count right |
| Card grid | 2 / 3 / 4 / 5 / 6 columns | auto-fill minmax(130px) → 8 columns at 1440 | explicit breakpoint columns |
| Card hover | `-translate-y-1`, 200ms | none | same |
| Tabs | 6px 12px, radius 5.76px, 12px/500, gap 6px | already matched | verified unchanged |
| Stats modal panel | 360px, p-8, 1px rule with skew accent, arc + dot texture, `LVL` tag | 380px, dashed rule, bracket corners, `LV` tag | 360px, accent rule, 44px tools, arc + dots, `LVL` |
| Footer clearance | chat bar sits above the footer | bar overlapped footer | page reserves 64px |

## Still different, and why

| Piece | Reference | Ours | Status |
|---|---|---|---|
| Christmas mode | freezes the page and covers the viewport with a winter card (frost fronds, snowflake, `MERRY CHRISTMAS`) plus falling snow | falling snow only | not built; the winter card art is a reference asset and the freeze needs a page snapshot |
| Name treatment | `tier-trophy-silver` gradient on the h1 for Silver tier | flat white | tier classes exist for some tiers, not wired to the h1 |
| Radar values | `T-0` chips with a filled pentagon | `▾ n` chips, faint fill | glyph differs; values are real for both |
| Rail | floating rail, 4rem, active item pill | same structure | visually equivalent |
| Watchlist content | 9 anime, 2 watching, 6 planning | 1 anime (real account) | data difference, not layout |

## Notes on honesty of the comparison

Ours is a real account with one real watchlist row, so empty-state spacing is exercised
on our side and not on the reference's. Every number on both pages comes from the
account it belongs to; nothing is seeded.
