# Design tokens (extracted from 38 live stylesheets, 800 KB)

No CSS custom properties carry the palette — only `--hdr-rail: 4rem`,
`--hdr-line`, `--i` exist. Colours and sizes are literal in the compiled CSS, so
these are counted from usage rather than read off a token file.

## Palette

| Role | Value | Seen |
|---|---|---|
| primary (accent) | `#a855f7` | 30 uses — buttons, active nav, focus rings |
| danger / live | `#ef4444` | 23 — destructive, live dot, error |
| text muted | `#8b929e` | 22 |
| text muted 2 | `#9ca3af` | 21 |
| text muted 3 | `#7d8595` | 21 |
| surface (deep) | `#04140a` | 20 — the near-black green-black page base |
| surface | `#0a0a0a` | 19 |
| text | `#ffffff` | 18 |
| warning | `#fbbf24` | 17 |
| text soft | `#e5e7eb` | 14 |
| gold | `#e5b85e` | 12 — rank/tier accents |
| card | `#0b0c11` | 12 |
| card alt | `#0a0b10` | 12 |
| orange | `#f97316` | 11 |
| fuchsia | `#d946ef` | 11 |
| paper | `#e7e9e4` | 11 — editorial/news surfaces |
| surface deeper | `#06070a` | 10 |
| cyan | `#06b6d4` | 9 |
| emerald | `#10b981` | 9 |
| teal | `#14b8a6` | 9 |

Hairlines and glass are white at low alpha, not grey hexes:
`rgba(255,255,255,.04 / .05 / .06 / .07 / .08 / .09 / .10 / .12 / .14 / .16)`,
with `rgba(0,0,0,.5)` for scrims. The single most common border is
`rgba(255,255,255,.07)` and the most common hover fill is
`rgba(255,255,255,.10)`.

## Type

Two families plus a serif for editorial pages:

- `Inter` (`--font-sans`) — everything.
- `ui-monospace` (`--font-mono`) — numerals: timers, XP counters, ranks, chess clocks.
- `Playfair Display` — news/hero headlines.

The scale is dense and small; 10–13 px carries most of the UI:

| Size | Uses |
|---|---|
| 12px | 44 |
| 11px | 39 |
| 13px | 27 |
| 10px | 27 |
| 10.5px | 17 |
| 14px | 15 |
| 12.5px | 15 |
| 11.5px | 13 |
| 15px | 12 |
| 17px | 5 |

Rem-based sizes cluster at `.6/.68/.7/.72/.75/.8rem`. Uppercase micro-labels use
`letter-spacing: .2em` with 10–11 px.

## Radii

`50%` (avatars, 56 uses), then `6px` (38), `8px` (32), `4px` (18), `3px` (13),
`7px` (12), `10px` (11), and `0` (17). Cards are 8–10 px, controls 6 px, badges
3–4 px.

## Spacing

Gaps: 2, 6, 8, 10, 12 px dominate (8px is by far the most common at 35 uses).
Paddings: `10px 12px` (the default control padding), `10px`, `8px`, `0 10px`, and
Tailwind's `--spacing * 3/4/5/6/8` scale elsewhere.

## Elevation

```
card hover     0 16px 40px #000000b3
modal          0 24px 60px -12px #000000e6, inset 0 1px #ffffff0a
menu           0 4px 12px #0000001a, 0 0 0 2px #0003
small          0 2px 8px #0000004d
danger glow    0 0 8px #ef4444
selected ring  inset 0 0 0 2px color-mix(in oklch, var(--primary) 70%, white)
```

## Motion

Durations actually used: `.14s` and `.2s` for colour/border, `.15s` for opacity,
`.3s` for panels, `.5s` with `cubic-bezier(.16,1,.3,1)` for transforms (the
expo-out curve used for drawers, cards and page transitions), `1s` for ambient
loops.

Named keyframes shipped (names are hashed per component, suffix kept):

```
wp-fade-up        wp-slide-left     wp-slide-right    tb-menu-in
tb-menu-in-down   tb-pop-in         tb-jiggle         ep-grid-pop
ep-slide-in       fadeInScale       pop-in-theater    progress-shimmer
shimmer           pulse             count-glitch      nb-glint
nb-breathe        nb-flash          nb-strike         nb-wave
ct-rise           subtitle-toast-slide                subtitle-toast-spin
zen-loader-spin   sound-prompt-in   tc-big / tc-big-gaze / tc-big-lids / tc-big-open
```

`wp-*` are the watch-page entrance animations, `tb-*` the top-bar menus,
`ep-*` the episode grid, `nb-*` the nameplate effects, `tc-*` the site mascot,
`zen-loader-spin` the loader, and `subtitle-toast-*` the in-player subtitle
notice. Respect `prefers-reduced-motion` by dropping to opacity-only.

## Structural notes

- `color-scheme` is declared once, in the HTML (`class="dark"` on `<html>`), and
  the source comments warn that setting it from script after load changes the
  root text colour mid-page. Dark only; there is no light theme.
- The header rail is a fixed `4rem` (`--hdr-rail`).
- Tailwind v4 syntax (`color-mix(in oklch, …)`, `--tw-*` namespaces) is in use.
