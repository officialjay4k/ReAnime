# Liquid glass — applied surfaces

Library: `svelte-liquid-glass` 0.3.0 (Svelte 5 attachments, installed from npm).
API used exactly as documented: `createMaterial(defaults)` from the root export,
attached with `{@attach material({})}`. No wrapper component, no provider, no
stylesheet. `createMaterial` is safe on the server; the browser applies after
hydration and the class-based background/blur stay as the pre-hydration base.

## Presets (`src/lib/glass.ts`)

| Preset | Surface | Material | radius | thickness | ior | blur | saturation | tint |
|---|---|---|---|---|---|---|---|---|
| `headerGlass` | header backdrop layer | tinted | 0 | 10 | 1.4 | 20 | 1.15 | `rgba(5,6,10,.66)` |
| `searchGlass` | header search pill | clear | 9999 | 10 | 1.46 | 3 | 1.3 | `rgba(0,0,0,.32)` |
| `bottomNavGlass` | mobile bottom nav | tinted | 0 | 8 | 1.4 | 18 | 1.15 | `rgba(4,5,9,.76)` |

The tints and radii match each surface's existing look (r 0 bars, 9999 pill), so
the material adds refraction, not a new palette.

## Surfaces that got glass (all already blurred + translucent)

1. **Header glass** — `Header.svelte`, the `bg-black/80 backdrop-blur-2xl` layer.
   The scroll-driven `opacity` moved onto a wrapper: writing `style` on the glass
   host rewrote the attribute and wiped the material's inline styles.
2. **Header search pill** — `Header.svelte`, the `bg-black/40 backdrop-blur-sm`
   trigger (kept the 9999px pill). `background-color` was dropped from its
   transition because the material owns that property.
3. **Mobile bottom nav** — `BottomNav.svelte` (`#05060ac7` + `blur(20px)`).

## Deliberately skipped

| Surface | Why |
|---|---|
| Footer (`bg-black/90` + blur), toasts (`#0b0b0d/95`), `FilterDropdown` (`/98`), header user menu (`#0a0a0af5`) | effectively opaque — no backdrop to refract |
| Auth, search palette, confirm, share dialogs (`bg-[#0a0a0a]`) | opaque solid panels |
| Chat dock (`#000` panels) | solid |
| Modal scrims (`bg-black/80…95`) | their job is to dim, not to be seen through |
| Player, `stream-glass.css`, `liquid.css`, watch routes | streaming lane, off limits |
| Sidebar gradient rail (`sb-bg`) | gradient fade, not a blur; glass would replace the gradient |
| Profile banner top (`banner-glass-top`), shop price/state pills, hero arrows, profile mini buttons | small inner effects, not floating chrome; extra filters without payoff |
| Community composer header (`bg-muted/20` + blur) | inner card header, not a floating surface |
| `ContinueWatchingV1` cards | component not mounted anywhere |


## Dropdown / popover inventory (glass + frost)

Every dropdown box gets `menuGlass` (tinted, radius overridden to its own) and
the `.lg-frost` readable layer (`::before`, `rgba(9,10,15,.86)`).

| # | Dropdown | Location | radius | Reachable in local build |
|---|---|---|---|---|
| 1 | Header nav ("More"/groups) | `Header.svelte .hud-menu` | 0 (chamfer clip) | yes (768/390) |
| 2 | Header account menu | `Header.svelte .user-menu` | 12 | no (signed-in only) |
| 3 | Christmas options | `Header.svelte .xt-pop` | 12 | yes (Christmas) |
| 4 | Notifications | `NotificationsMenu.svelte .nm-panel` | 10 | no (signed-in only) |
| 5 | Search filter dropdowns | `FilterDropdown.svelte .dropdown-menu` | 8 | yes (390/768) |
| 6 | Leaderboard range select | `RangeSelect.svelte .rs-menu` | 0 (chamfer clip) | yes |
| 7 | Leaderboard limit select | `LimitSelect.svelte .rs-menu` | 0 (chamfer clip) | yes |
| 8 | News sort | `news/+page.svelte .news-menu` | 8 | yes |
| 9 | Anime language picker | `anime/[id]/+page.svelte [role=listbox]` | 6 | no (needs episode data) |
| 10 | Community post-type picker | `community/+page.svelte [role=menu]` | 8 | no (signed-in only) |
| 11 | Community thread actions | `community/[slug]/+page.svelte [role=menu]` | 8 | no (needs a thread + session) |
| 12 | Comment actions | `CommentsSection.svelte [role=menu]` | 8 | no (own comment + session) |
| 13 | Profile actions | `ProfilePage.svelte .pf-menu` | 10 | no (profile needs account store) |
| 14 | Landing search suggestions | `+page.svelte` DOM panel | 12 | yes |

Native `<select>` elements are not listed: their option list is painted by the
OS and cannot be styled. There is no rendered settings "export menu" (the
`export-menu` CSS is unused; Export is a button).

Measured on the reachable ones: `backdrop-filter` is
`url("#sgl-map-N") blur(14px) saturate(1.12)` in Chromium, `::before` frost is
`rgba(9, 10, 15, 0.86)`, radii match the table. Escape closes the header menu and
the filter dropdown; clicking outside closes both. All boxes stayed inside the
viewport at 390/768/1440.

## Further transparent surfaces now covered

| Surface | Rule |
|---|---|
| Footer | `footerGlass` (blurred `bg-black/90` bar) |
| Landing hero search field | `fieldGlass`, radius 12 |
| Hero carousel arrows | `controlGlass`, radius 4 |

Still deliberately skipped as opaque/solid: auth/palette/confirm/share dialogs,
toasts, chat dock panels, user-menu was *not* skipped (it is a dropdown), modal
scrims, sidebar gradient rail, `banner-glass-top`, shop price/state pills and the
profile mini buttons (micro badges, repeated per card), community composer header
(its backdrop is the opaque card).

## Verification

- Chromium: `backdrop-filter: url("#sgl-map-N") blur(...) saturate(...)` on all
  three surfaces (live SVG displacement), tint applied, radii 0/9999/0.
- Firefox: `backdrop-filter: blur(...) saturate(...)` (documented CSS fallback,
  no SVG pass) — screenshot `firefox-scrolled.jpg`.
- Forced colors: background becomes `rgb(255,255,255)`, `backdrop-filter: none`
  (the library's opaque system-colour fallback).
- No layout shift: header height 65/73/81 at 390/768/1440 (unchanged); pill
  320×48 at (174,16) at 1440 (unchanged); nav stays 68px tall.
- Reduced motion: the material adds no motion (no `motion()`/`glare()` used), so
  the existing `prefers-reduced-motion` rules are untouched.
- Text contrast checked on the darkest and busiest backdrops in normal and
  Christmas mode (header nav, search placeholder, kbd caps, bottom-nav labels).
- `svelte-check` 0 errors; full unit suite 716 passed; production build OK.

Screenshots: `1440-top.jpg`, `1440-scrolled-normal.jpg`,
`1440-scrolled-xmas.jpg`, `390-nav.jpg`, `chromium-scrolled.jpg`,
`firefox-scrolled.jpg`.
