# reanime.cz Christmas mode — captured evidence

Read-only teardown of the **v1** (`https://reanime.cz`) Christmas mode, captured
2026-12-21 by the Investigator agent. Nothing here is applied to v2; it is reference
material for porting the feature.

Full write-up: [`../reports/2026-12-21-0135.md`](../reports/2026-12-21-0135.md)
(clone recipe in section 10).

## What to use

| Path | Contents |
|---|---|
| `assets/XmasSnow.CE40TLT0.css` | complete snowfall stylesheet (keyframes, tilts, mobile steps, reduced-motion) |
| `assets/XmasSwitchOverlay.CQ8gEXe-.css` | complete switch-overlay stylesheet (46-shard animation, timings) |
| `assets/0.D4djxAG8.css` | app CSS; `html.xmas` variables + `[data-xmas-style=frost]` rules |
| `assets/snow-*.webp`, `frost-card*.webp` | original snow + card-frost textures |
| `assets/xo-ice.bin`, `xo-frost.bin` | runtime-generated 1440×900 ice/frost textures (JPEG/WebP) |
| `anim.json` | opening timeline, 24 frames + class state |
| `capture2.json` | full `.xo` outerHTML (53 KB), CSS vars, closing timeline |
| `capture3.json` | options popover HTML, off-transition, caption/shard samples |
| `capture4.json` | shard sample, caption letters, snow cycle, slider |
| `variants.json` | slider mapping, `?xmas_style=none`, reduced motion, `/watch` |
| `pages.json` | per-route state at 1440/390 (19 routes) |
| `snowlong.json` | 90 s sampler — one shower per load |
| `shots/` | 144 screenshots: animation frames, per-route, detail crops, sliders |

## Key facts

- Enable: cookie `xmasTheme=1` / `localStorage.project_r_xmas_theme=1`; style via
  `?xmas_style=frost|none` → `data-xmas-style`.
- Opening ≈2.4 s: `.xo` mounts at ~160 ms, `xmas xf-caps` at ~1.1 s, `xo-clip-on` at
  ~1.7 s, unmount ~2.4 s, then `.xs` snow. Closing ≈1.7 s.
- Snow: 3 parallax layers, one shower of 7.5–10.5 s per load; slider 0–100 maps
  `--xs-peak ≈ 0.55 + 0.0045×v`; 100 = continuous (drops `xs-showers`).
- `/watch/:slug` gets the theme but **no snow** (no `.xs` node).
- `prefers-reduced-motion: reduce` hides snow, keeps theme.

Do not edit v1; this folder is evidence only.
