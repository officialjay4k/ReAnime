# Public profile — parity record

Reference: `https://reanime.cz/@itzjay4kTV` (signed in, throwaway account).
Ours: `https://ch.4kun.top/@J5rdyn` (public, real account, one real watchlist row).

Screenshots: `docs/reanime-notes/profile-1440.png`, `profile-390.png`,
`profile-xmas-1440.png`, `profile-statscard.png` (reference) and
`docs/parity/ours-profile-1440.png`, `ours-profile-390.png`, `ours-statscard.png` (ours).

## Matched in this pass

| Piece             | Reference                                                                           | Before                                        | Now                                               |
| ----------------- | ----------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------- |
| Banner height     | 208 / 256 / 320 / 384px by breakpoint                                               | flat 330px                                    | same breakpoints                                  |
| Banner light      | two blurred radial fields (primary left, indigo→violet right), faint grid, vignette | star dots + flat fade                         | light fields + 48px grid + vignette               |
| Avatar            | 96 / 112 / 144px, 4px #070707 ring                                                  | 112px flat                                    | responsive, ring                                  |
| Level badge       | hexagon svg 36×42, silver gradient, cyan stroke, LV over number                     | 28px rounded pill                             | hexagon crest, hover scale 1.03                   |
| Stats row         | 3 columns: Completed / Watching / Planning                                          | 5 columns (added Episode, Day)                | 3 columns                                         |
| Watchlist header  | title left, count right                                                             | count inline after title                      | title left, count right                           |
| Card grid         | 2 / 3 / 4 / 5 / 6 columns                                                           | auto-fill minmax(130px) → 8 columns at 1440   | explicit breakpoint columns                       |
| Card hover        | `-translate-y-1`, 200ms                                                             | none                                          | same                                              |
| Tabs              | 6px 12px, radius 5.76px, 12px/500, gap 6px                                          | already matched                               | verified unchanged                                |
| Stats modal panel | 360px, p-8, 1px rule with skew accent, arc + dot texture, `LVL` tag                 | 380px, dashed rule, bracket corners, `LV` tag | 360px, accent rule, 44px tools, arc + dots, `LVL` |
| Footer clearance  | chat bar sits above the footer                                                      | bar overlapped footer                         | page reserves 64px                                |

## Still different, and why

| Piece             | Reference                                                                                                                  | Ours                                                               | Status                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Christmas mode    | freezes the page and covers the viewport with a winter card (frost fronds, snowflake, `MERRY CHRISTMAS`) plus falling snow | same overlay: 121 `.xo*` nodes, 3 frost bands, 46 shards, `xo-run` | built; peak frame in `xmas-freeze-1440.png`                                                                                 |
| Name treatment    | `tier-trophy-silver` gradient on the h1 for Silver tier                                                                    | gradient-clipped text, stroke and glow via `tier-trophy-*`         | wired; the level-1 account shows `tier-trophy-basic`, silver starts at 20. Computed style in `ug028-open-items-verified.md` |
| Radar values      | `T-0` chips with a filled pentagon                                                                                         | `T-0` chips, 40x20 at 10 px, `T-` in bold                          | matched; measured below                                                                                                     |
| Rail              | floating rail, 4rem, active item pill                                                                                      | same structure                                                     | visually equivalent                                                                                                         |
| Watchlist content | 9 anime, 2 watching, 6 planning                                                                                            | 1 anime (real account)                                             | data difference, not layout                                                                                                 |

### The Christmas row, checked

Toggling the header's snowflake on `/@J5rdyn` at 1440×900 puts the freeze overlay on the
page: `document.querySelectorAll('[class*="xo"]')` returns 121 nodes with
`xo c-7l82dr xo-run … xo-clip-near xo-clip-on`, three `.xo-band` frost bands, 46
`.xo-shard` polygons, and `MERRY` present in the text. The peak frame is
`docs/parity/xmas-freeze-1440.png`. The overlay is shared with the rest of the site, so
this is not a profile-only behaviour; it was listed as missing here because the last
audit looked at the profile before the overlay landed.

## Notes on honesty of the comparison

Ours is a real account with one real watchlist row, so empty-state spacing is exercised
on our side and not on the reference's. Every number on both pages comes from the
account it belongs to; nothing is seeded.

## Measured pass, 2026-12-21 (1366 × 668, reference signed in)

Both pages measured with `getBoundingClientRect()` at scroll 0, and both screenshots
taken in the same browser so the numbers compare directly.

| Element        | Reference                                                                     | Ours                         | Verdict   |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------- | --------- |
| Banner box     | `[64, 0, 1292, 384]`                                                          | `[64, 0, 1292, 384]`         | identical |
| Banner texture | 20px dot matrix, `rgba(255,255,255,.12)`, layer `opacity .4`                  | same                         | identical |
| Banner light   | two circles: primary 32×28rem `0.30` blur 90, indigo 34×30rem `0.25` blur 100 | same sizes and opacities     | identical |
| Avatar         | 144px, 4px `#070707` ring, top at 306                                         | 144px, same ring, top at 306 | identical |
| Level crest    | 38×44 at x 155                                                                | 38×44 at x 155               | identical |
| Name           | 30px/800, tier plate, y 300                                                   | 30px/800, tier plate, y 306  | 6px lower |
| Handle         | 14px/600, zinc-200                                                            | 14px/600, zinc-200           | identical |
| Stats counts   | 30px/700 at y 397                                                             | 30px/700 at y 397            | identical |
| Stats labels   | 10px/700, 0.5px tracking, zinc-300, drop shadow                               | same                         | identical |
| Stats columns  | 67 / 59 / 58 wide, 48px apart                                                 | 67 wide, 48px apart          | identical |
| Rail items     | 13, including `Support`                                                       | 13, same order               | identical |

What still differs, and why:

- **Name colour.** The reference account is level 23 (silver plate); ours is level 1
  (basic, green). Same CSS class, different tier — data, not layout.
- **Rail badges.** Their `Community` shows `99+` and the bell shows `28` because that
  account has unread items. Ours has none, so no badge renders. Faking one would break
  the no-fake-data rule.
- **Radio widget** in the bottom bar is a deliberate addition, not on the reference.
- **Snow.** Both sites only draw it when the Christmas theme is on. A fresh context on
  either site shows no snow; the flakes in an earlier comparison came from our own
  browser having the theme switched on for `ch.4kun.top`.
- **Christmas tooltip** appears once per browser; the reference screenshot had it
  dismissed.

## Re-measured 2026-12-21 (live capture, signed in)

Captured with `scripts/ref-capture.mjs` into
`docs/reanime-notes/extract-2026-12-21/profile/` (screenshots at 390/768/1440/1920,
`boxes-<width>.json`, `page.html`, `css.json`). The extract from earlier the same
day (`extract-2026-12-21/shots/profile-1440.png`) shows the same page.

Geometry parity, reference vs ours at 1440:

| element        | reference                            | ours |
| -------------- | ------------------------------------ | ---- |
| avatar         | 144×144 at (139, 304)                | same |
| level crest    | 38×44 at (192, 414)                  | same |
| name           | 30 px/800 at (307, 300)              | same |
| XP bar         | 219×6 at (307, 413)                  | same |
| folder pills   | 28 px high at y=532, radius 5.76     | same |
| card           | 189×312, cover 189×252, radius 7.2   | same |
| card title     | 13 px/500 at (155, 865)              | same |
| header figures | 30 px/700, row 280 px wide at x=1076 | same |

At 390: name 24 px at y=272, pills at y=523, cards 166×281 at (16, 592) — all
matched.

Behaviour differences found and closed:

- pill counts and tab filtering (were always zero),
- counts now server-side (`folderCounts`) and the label uses `total`,
- header figures now the plain folder counts rather than the stats endpoint's
  rewatching-folded numbers.

Still open:

- **Custom folders.** The reference payload carries `customFolders: []` and its
  pills are a scrolling carousel (`folder-embla`) that would include them. We
  show the seven built-in folders only and do not model user folders.
- **Row field names.** The reference nests the show under `anime` and keeps
  `folder` in upper case (`PLANNING`); our API keeps `status`/`folder` in title
  case and adds `anime`. The page is agnostic, but a byte-level contract match is
  not there.
- **Card action icon.** Pencil when the viewer's list holds the title, plus when
  it does not; the reference does the same, so this only differs when signed out.

## The `h1` width "mismatch" was the username length, not the typography

Task B listed a 102 px vs 162 px `h1` at 768 and 79 px vs 128 px at 390. Comparing
the two pages with the _same_ string in the heading settles it:

| width | reference `h1` | ours `h1`      |
| ----- | -------------- | -------------- |
| 390   | 72 × 32, 24 px | 72 × 32, 24 px |
| 768   | 91 × 36, 30 px | 91 × 36, 30 px |

Both headings carry the same class list
(`text-2xl font-extrabold tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] sm:text-3xl tier-trophy-basic`),
the same family (`"Inter Variable", Inter, sans-serif`), size, weight (800) and
tracking (−0.6 px at 24 px, −0.75 px at 30 px). The earlier numbers came from
measuring `owner` (5 characters) on the reference against `qaactivity2` (11
characters) on ours; eleven characters are simply wider than five. Nothing to fix.

One caveat recorded for honesty: the reference's own `h1` measured 102 px on one
visit and 91 px on another for the same `owner` string, so its web font settles
late enough to shift a measurement taken before `document.fonts.ready`.

## Measured pass, 2026-12-23 (stats card, 1440 x 900)

The stats modal is only reachable with a session, so it was captured by mounting
`StatsCard` with this account's real metrics (`grind 1, yapper 0, support 0, binge 0,
streak 1`, level 1) at 1440x900 and measuring both renders the same way: ours from the
live box model, the reference from its screenshot's border pixels (the 1 px
`rgba(255,255,255,.08)` frame reads as value 18 against the flat `#0a0a0a` interior).

| Piece       | Reference                                       | Ours                                       |
| ----------- | ----------------------------------------------- | ------------------------------------------ |
| Card box    | x 503-862, y 196-703 (360 x 508)                | x 503-862, y 197-701 (360 x 505)           |
| Radar box   | 300 x 300, centred                              | 300 x 300, centred                         |
| Chip        | 42 x 21 at 10 px, `T-` bold then the value      | 40 x 20 at 10 px, `T-` bold then the value |
| Axis labels | `//` prefix, 128 px boxes on five points        | same                                       |
| Tools       | download, flip, close stacked right of the card | same                                       |

The earlier `ours-statscard.png` showed a 390 px tall card; that capture predates the
current card and is superseded by `ours-statscard-1440.png`.

What this settles is that the card is not a redraw of the reference at a different
scale — it is the same 360 px card with the same 300 px radar and the same chips, 3 px
tall of it apart. The one thing the pixels cannot settle from a single screenshot is the
fill opacity inside the plotted polygon at non-zero values, because the reference capture
was taken at level 23 with every metric at 0; ours draws the polygon with the accent
colour at 15 % fill (`color-mix(in oklch, var(--primary) 15%, transparent)`), which is
what the reference's own zero-value screenshot is consistent with.
