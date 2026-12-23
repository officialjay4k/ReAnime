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
