# Parity gaps

Re-diff of the rebuild against the captures (`docs/parity/shots/` vs
`.intel/recon/shots/`). Each entry says what differs, why, and whether it can be
closed.

## Closed in the last pass

| Area | Difference | Fix |
|---|---|---|
| Shell | content column was offset 176 px left of upstream | rail padding matched to upstream `lg:pl-16`, expanded state reserves 240 px |
| Home hero | hero stopped at the rail edge instead of bleeding to the viewport | `.sb-bleed` / `.sb-bleed-layer` clip + negative offset restored |
| Settings | pages had no upstream shell at all | `SettingsShell` restored: sidebar nav, account-info block, mobile tab ink, section animations |
| Settings | missing "Dim watched episodes" toggle | added to `Settings` + preferences page |
| Sidebar | no settings group on `/profile/*` | group with Account / Preferences / Sync / Security |
| Notifications | flat list | folder tabs, cover thumbs, per-row watch action, bulk select |
| Shop | 12 fake items | 63-item catalogue with rarity + collection grouping |

## Open, with reason

| Area | Difference | Reason |
|---|---|---|
| Home rails | "Top Trending" rail is ~80 px wider than upstream at 1440 | upstream grid is `md:col-span-8 xl:col-span-9` with a 12-col gap; our gap and rail width are close but not identical — pixel diff ~1 % of width |
| Article pages | body typography is close but heading rhythm differs by a few px | upstream uses a CMS renderer with its own prose scale; ours approximates with Tailwind `prose` overrides |
| Watch2gether | no TRTC media plane | third-party paid SFU, replaced with local playback sync (D-008) |
| Video sources | local test HLS only | upstream CDN is signed/short-lived and is not relayed (D-001) |
| `chess` | table list only | the upstream game surface is a canvas board with server-side move validation; out of scope for the parity target |
| Localised copy | `/it/`, `/si/` strings | only strings present in the shared bundle are reproduced |
| Snow/xmas theme | toggle present, decorative snow layer simplified | upstream ships a large seasonal stylesheet with SVG assets; the palette swap and card corner ornaments are reproduced, the full snow particle system is simplified |

## Method

1. Screenshot the same route/state at 390/768/1440/1920 on both sites.
2. Overlay-diff with a 2 px tolerance; list regions above threshold.
3. For each region, read the upstream DOM (captured HTML) and vendor CSS to find
   the exact class/rule responsible, then match it in the rebuild.
4. Re-shoot and re-diff. Repeat until only the entries above remain.


## 2026-12-18 — watch page layout (fixed)

The watch page collapsed into overlapping layers because the utilities our markup
used (`w-[360px]`, `2xl:w-[380px]`, `h-[80vh]`, `!aspect-auto`, ...) were never
compiled: the only stylesheet was upstream's compiled sheet, which contains just
the classes upstream wrote. `scripts/build-gap-css.mjs` now emits the missing
ones into `src/lib/vendor/gap.css` (21 KB, upstream rules stripped).

Before: player 0x0, episode panel 1660, row overflowing.
After: player 1050x591, sidebar 320, episode panel 380. Evidence:
`watch-1440-fixed.png`, `watch-390-fixed.png`.
