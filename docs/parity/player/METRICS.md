# Watch page metrics — v1 vs clone (1440×900, guest)

Measured with Playwright `getBoundingClientRect()` + `getComputedStyle()` on both
sites. `v1` is `https://www.4kun.top/watch?id=154587&ep=1`, `clone` is
`https://ch.4kun.top/watch/attack-on-titan-p9y2p9?ep=1`.

| Element | v1 | clone | notes |
| --- | --- | --- | --- |
| Sidebar rail | 224×full, x=0 | 224×full, x=0 | expanded labelled rail is the default; `sidebar_expanded` persists the shrink toggle |
| Sidebar item | 208×40, x=8 | 208×40, x=8 | icon at x+12, label at x+43, 12.5px/600 |
| Player column | 714×401, x=273 | 704×396, x=272 | 10px narrower: clone page is taller than the viewport so a 10px scrollbar takes width; v1's page fits 900px |
| Episode list | 346 wide, gap 42 | 348 wide, gap 42 | `xl:w-[348px]` + `.watch-row { column-gap: 2.625rem }` |
| Top-left control pill | 247×58, r=16, 5 buttons | 247×58, r=16, 5 buttons | capture / speed / PiP / cast / fullscreen |
| Capture button | x=306, 40×40 | x=305, 40×40 | saves the current frame as PNG |
| Volume button | 40×40, inset 24 from top-right | same | opens the vertical slider |
| Centre controls | 96 play, 64 skip, circles | same | |
| Quality + subtitles | 48×48, 60 apart, 72 from right edge | same | quality button was missing: guest `maxHeight` filter emptied the level list |
| Player top offset | y=418 | y=106 | v1 has a leaderboard/banner block above the player; clone omits it |
| Watch page padding | 49 left / 65 right | 48 / 64 | `xl:pl-12 xl:pr-16` |
| Scrollbar | 10px rail, translucent thumb | same | `::-webkit-scrollbar` rules copied |

## Fixed in this pass

1. Sidebar defaulted to the 64px icon rail; v1 opens the 224px labelled rail.
   Added `ui.sidebarExpanded` (default true), `.sb.is-expanded` rules, and the
   "Shrink the sidebar to symbols" / "Expand the sidebar" toggle.
2. Sidebar labels were `display:none` outside the settings rail; un-hid them for
   the expanded rail at 12.5px/600 with ellipsis.
3. Grid track overflowed to 221px (a child's min-content); constrained with
   `grid-template-columns: minmax(0, 1fr)`.
4. `md:rounded-2xl` still computed from the vendored `--radius`, leaving the
   player pill at 12px instead of 16px. Re-declared the breakpoint radius
   utilities in `radius.css`.
5. Missing "Capture frame" button — added, canvas → PNG download.
6. `/api/v1/stream/sources` only consulted the local media table, so the
   documented `?anilist=` call (and a slug call) answered with an empty list
   while `/stream/resolve` returned servers. It now accepts `anilist`, `anime`,
   `id` and `slug`, and resolves through the same playback path.
7. Quality menu button disappeared for guests: `maxHeight` filtered the level
   list to nothing on single-rendition streams. It now only caps the starting
   level and the menu lists every rendition.

## Open

- Home page card grid: v1 renders a 6-column grid (170px cards, 20px gaps,
  48px gutters at 1440); the clone still uses horizontal `SectionRow`
  carousels with ~221px cards. Not part of the watch page, next workstream.
- Player vertical offset (y=106 vs 418) — v1 has a banner slot above the player.
