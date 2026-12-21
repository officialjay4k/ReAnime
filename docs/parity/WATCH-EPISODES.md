## 2026-12-21: episode panel measured against the reference

Every value below was read from the live sites with Playwright, not estimated.

**Card (list view).** `.ep-card` 10 px radius, black fill, `margin-bottom: 8px`, 94.9 px tall at
a 366 px panel. `.ep-inner` padding `9.6px 11.2px`, gap `11.2px`. `.ep-thumb` 112×63, 7 px
radius, `rgb(10,10,12)`, thumbnail drawn at `opacity: .8` and `1` on hover. Title 13 px/700,
description 12 px/400 in `rgb(139,146,158)` clamped to two lines, footer `padding-top: 5.6px`.
Colours match to the value: idle title `rgb(229,231,235)`, episode number and description
`rgb(139,146,158)`, air date `rgb(125,133,149)`, playing title and number the primary green,
idle border `white/6`, playing border `primary/30`. The play chip is `32×32`, `rgba(0,0,0,.72)`,
`1px white/18`, corner clip `polygon(20% 0,100% 0,100% 80%,80% 100%,0 100%,0 20%)`, hidden
until hover except on the playing card. A diff of twenty computed properties across the idle
and playing card returned no differences.

**Grid (default view).** Cells are `h-10`, `text-[12px] font-bold tracking-widest`, corner
clip `polygon(10px 0,…)`, with two 4 px corner ticks. Idle `border-white/[0.06] bg-black
text-zinc-400`, playing `bg-primary text-black` with a `white/50` border and no glow, filler
`border-amber-500/40 bg-amber-500/10 text-amber-300` and no stagger. Columns follow the
reference ladder: 5 / 6 / 7 / 8 / 9 / 10 at 0 / 40 / 48 / 64 / 80 / 96 rem, container
`max-h-[26rem]` until `lg`.

The ladder needed its own rule. The generated sheet defines the base `grid-cols-*` unlayered
and the responsive variants inside `@layer utilities`, so the base won at every width and the
panel stayed five columns wide; `.ep-grid` in `episodes.css` now owns the columns.

**Header.** `h2` "Episodes" (`text-lg font-medium xl:text-xl`), count chip
`border-white/[0.07] bg-white/[0.05] px-2 py-0.5 text-xs font-semibold text-white/70`, range
button `1-100` with a rotating chevron. The reference keeps the range button visible while a
search runs; so do we.

**Search.** Matches the episode number *and* the title, case-insensitively, and caps the
result at 100 cards — `luffy` returns 100 rows ending on episode 688 upstream and here,
`12` returns 32, `zzz` returns none.

**Empty state.** Cloned from the reference: 64 px circle with a magnifier, "No episodes
found", "Try searching with different keywords", and a `bg-primary/20` "Clear search" button
that clears the query.

**Spoiler shield.** One click blurs every description with `filter: blur(4px)` and
`user-select: none` — 61 of 61 cards on One Piece, same count as upstream.

**Preferences.** View (list/grid), shield state and the per-title audio filter are written to
cookies (`episodeView`, `spoilerMode`, `epAudio:<id>`) with a one-year lifetime and
`SameSite=Lax`, so a reload keeps the panel exactly as it was left.

**Two deliberate deviations.**

- On touch input the grid cells are 44 px tall instead of 40. `src/app.css` grows every
  control to a 44 px target under `(pointer: coarse)` for WCAG 2.5.8; the reference ships 40.
  A mouse or trackpad sees the reference height.
- `rounded-lg` resolves to 7.2 px upstream (their theme scales `--radius-lg` to `.45rem`) and
  to 8 px here. The search field and the "Clear search" button are pinned to 7.2 px; the
  token itself is left alone so the rest of the app keeps its audited radii.

**Timing.** Cold load of `/watch/one-piece-xamk74?ep=1&lang=dub`: first byte at 370 ms,
episode panel present in the DOM at 574 ms, with the sub/dub and HD chips in the server-rendered
document.
