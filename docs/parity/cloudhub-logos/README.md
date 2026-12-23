# CloudHub logo pass — evidence

Source assets (unchanged in repo): `static/brand/cloudhub-logo.png` (normal) and
`static/brand/cloudhub-logo-xmas.png` (Christmas). Every derived file below is the
same mark cropped to its own transparent bounds (no redraw, no recolor, no
distortion), then scaled proportionally onto the slot's existing canvas so layout
and intrinsic sizes are unchanged.

## Placement checklist

| # | Placement | File / how it is referenced | Normal asset | Christmas asset | Status |
|---|-----------|-----------------------------|--------------|-----------------|--------|
| 1 | Header (every page) | `src/lib/components/Header.svelte` — `only-plain` / `only-xmas` pictures | `/logo-480.png` + `.webp` | `/logo-xmas-480.png` + `.webp` | ✅ 390/768/1440, both themes |
| 2 | Landing hero | `src/routes/+page.svelte` — `only-plain` / `only-xmas` pictures | `/logo-480.png` + `.webp` | `/logo-xmas-480.png` + `.webp` | ✅ 390/768/1440, both themes |
| 3 | Footer | `src/lib/components/Footer.svelte` — `xmas.enabled` swap | `/logo-480.png` + `/logo-256.webp` | `/logo-xmas-480.png` + `.webp` | ✅ 390/768/1440, both themes |
| 4 | Profile stats card (front + back) | `src/lib/components/StatsCard.svelte` — `xmas.enabled` swap | `/logo-480.png` | `/logo-xmas-480.png` | ✅ rendered at 28px/48px in `placements-proof.jpg` |
| 5 | Favicons | `src/app.html` | `favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png` | static (not theme-switched) | ✅ 200, correct sizes |
| 6 | Apple touch icon | `src/app.html` | `apple-touch-icon.png` | static | ✅ 200, 180×180 |
| 7 | PWA icons | `static/manifest.json` | `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | static | ✅ 200, maskable 70% safe zone |
| 8 | OG image (landing) | `src/routes/+page.svelte` → `/og.png` (file was missing) | `og.png` 1200×630 | n/a | ✅ 200 |
| 9 | Share fallback | `src/lib/share.ts` → `/og-community.jpg` | `og-community.jpg` 1200×630 | n/a | ✅ 200 |
| 10 | Notification icon / badge | `static/sw.js` (uses `icon-192.png`, `favicon-32x32.png`) | same files | static | ✅ asset-level, no markup change |

Alt text / accessible names updated to CloudHub on placements 1–4.
Christmas mode resolves to the Christmas file on every theme-aware placement
(1–4); icons and share images are static by design.

Deliberately **not** touched (logo-image pass only): page titles, `og:site_name`,
manifest `name`/`short_name`, footer copyright, and the “Join Re:ANIME” dialog
heading — those are copy, not logo images.

## Notes

- Banner canvas stays 480×174 (and 256×93 for the footer webp); the mark keeps its
  own ~2.56:1 aspect, so it renders with a few transparent pixels of side padding.
  Rendered aspect at every slot matches the asset (e.g. header 154×56 at 1440).
- Square icon slots keep a black ground (`#000000`, the existing icon and
  `theme-color`), the mark composited on top; favicons stay transparent so the
  notification badge in `sw.js` is not a black square.
- The 16px favicon is a wide wordmark at native size, so it is small; it is the
  provided mark, not a substitute.

## Screenshots

`normal-*` / `xmas-*` at 390, 768 and 1440 for `landing` (`/`) and `home` (`/home`),
plus `placements-proof.jpg` (stats-card sizes, favicons, PWA icons, OG cards).
Raw DOM/bounding-box data: `report.json`.
