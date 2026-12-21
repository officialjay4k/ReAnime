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

## Batch 2 — five-item checklist (2026-12-18)

Measured on the live pair (`www.4kun.top` v1 vs `ch.4kun.top` clone, 1440×900,
headless Chromium) before and after each change.

8. **Shapes.** v1's episode badges are text-only pills: 35.3×19.5, radius 4px,
   9px/700, `letter-spacing: .225px`, sub `rgba(255,255,255,.1)` on
   `rgba(255,255,255,.95)`, dub `rgba(59,130,246,.15)` on `rgb(59,130,246)`.
   The clone rendered an icon + text inside a `clip-path` notched tag at
   45.7×14.8. Now text-only, 4px radius, 9px/700, same colours, 19.3px tall
   (31.7px wide — 3.6px narrower purely from font metrics).
   Player controls already matched v1: 40×40/12px cluster, 64×64 circles for
   skip, 96×96 circle for play, 48×48 circles for quality and subtitles.
9. **One provider per button.** The source row printed `HD-1/HD-2/HD-3`, three
   anonymous slots over three different providers. It now prints the provider's
   own label with the provider in the tooltip: `Vidstream-2 (anikoto)`,
   `HD-2 (reanime)`, `VidStreaming (kaa)`, radius 4px, 21px tall. Clicking
   `HD-2` swaps `video.currentSrc` to a different signed manifest and playback
   continues (`paused:false`, `error:null`).
10. **Seek preview.** The sprite sheet is served from our own relay
    (`/api/v1/stream/thumbnails/...`), so the preview is a local image, not a
    provider call: first paint after hover measured at **6 ms**. When a source
    publishes no sprite sheet, the first pointer move now paints the frame the
    main element already holds (`drawImage` from the live video) instead of
    waiting for a seek.
11. **Instant preferences.** `ch_volume`, `ch_muted`, `ch_playback_rate`,
    `ch_subtitles_enabled`, `ch_subtitle_track`, `ch_sub_settings` and the
    `project_r_settings` flags are all read in `useState` initialisers, so the
    first paint carries them. Verified by pre-seeding storage and loading cold:
    `volume:0.3 muted:true rate:1.25`, video playing at t=10.9s with no flash of
    the defaults. Volume and mute are now written back too (they were not
    persisted before), and applied to the element on `ready`.
12. **Keyboard.** Verified live: `ArrowUp` 0.3→0.4 (and unmutes), `m` toggles
    mute, `ArrowRight` +10s, `f` enters fullscreen (`document.fullscreenElement`
    true). Also present: space/k, j/l, a/d, ArrowDown, c, i, `,`/`.`, 0–9,
    Home/End.
13. **Provider fallback.** A source that errors (geo-block, dead host, VPN
    filtering) now advances to the next provider in the row once, recording the
    failure so the row does not loop. The relay already proxies manifests and
    segments through our worker, so a geo-blocked media host does not reach the
    viewer directly.
