# Christmas mode

The site ships a December theme: an ice palette, snow on the cards and buttons,
a snowfall layer, and a freeze/thaw overlay when it is switched. Everything here
is measured from the reference; the CSS is the reference's own file
(`src/lib/vendor/bundle.css`, section `html.xmas`), so there is no re-drawn
artwork anywhere.

## What turns it on

| Thing              | Where                             | Value                                                             |
| ------------------ | --------------------------------- | ----------------------------------------------------------------- |
| `html.xmas`        | root class                        | the theme layer, the palette swap and every snow rule hang off it |
| `html.xmas-swap`   | root class, ~1.6s during a toggle | kills every transition so the palette flips in one frame          |
| `html.xmas-arrive` | root class, ~5.7s                 | lets the flurry layer play once                                   |
| `html.xf-caps`     | root class, ~1s after `xmas`      | swaps the CSS-drawn snow caps for real `.xf-cap` elements         |
| `data-xmas-style`  | root attribute                    | `frost`, the only style the reference ships                       |

Persisted the same way the reference does it: cookie `xmasTheme=1` (10 years,
`path=/`, `SameSite=Lax`), `localStorage.project_r_xmas_theme`,
`project_r_xmas_style`, `project_r_xmas_amount`, and `project_r_xmas_hint` once
the first-visit tip has been shown. A fresh visitor gets the theme off; the
header's snowflake button switches it on with a freeze overlay.

## The snow layer (`src/lib/components/XmasSnow.svelte`)

Three tiled drifting sheets, `snow-far.webp` / `snow-mid.webp` /
`snow-near.webp`, each on a tilted wrapper (4°, 8°, 12°) and each falling on its
own loop: 30s, 20s, 16s. The layer is `position: fixed; inset: 0 0 38%` at
`z-index: 45`, pointer-transparent, `contain: strict`, and masked so the top is
solid and the bottom third fades out.

The amount slider maps to a peak opacity and to a set of thresholds:

| Amount | Peak        | Classes                                          |
| ------ | ----------- | ------------------------------------------------ |
| 100    | 1           | no `xs-showers`, so the sheets loop continuously |
| 70–95  | 0.865–0.978 | `xs-deep` (adds the near sheet), `xs-showers`    |
| 25–65  | 0.663–0.843 | `xs-showers`                                     |
| ≤ 20   | 0.55–0.64   | `xs-thin` (drops the mid sheet), `xs-showers`    |

`--xs-peak` is `min(1, 0.55 + 0.0045 × amount)`. Below Full the layer is a
shower, not a constant: `xs-on` is added for `--xs-len` (9s) and removed again,
so the snow arrives, holds and clears, then rests ~26s. On a touch device the
far and mid sheets switch to `steps()` timing, and under
`prefers-reduced-motion` the whole layer is `display: none`.

`/watch` is the one route that keeps the theme and drops the snow.

## The caps (`src/lib/xmas-caps.ts`)

While `xf-caps` is absent, the theme draws a snowcap on primary buttons with a
`:before` pseudo-element. A second after the theme lands, the client appends a
`.xf-cap` span to each capped control instead — same two assets (`--xf-snow` for
a button, `--xf-snow-sm` under 96px), same 15–24px height, positioned just above
the control, and the pseudo-element stops. The spans are re-scanned on DOM
mutation and on resize, so a control that appears later still gets one.

## The freeze / thaw overlay (`src/lib/components/XmasArrival.svelte`)

Timed from the reference: wash and two rings at 0, the frost bands at 60ms and
+300ms, gusts during the first second, the ice sheet covers at 1.05s, the
crystal and the fifteen letters of MERRY CHRISTMAS at 1.08s, the shake at 1.9s,
then the sheet breaks at 2.25s into 46 shards that fly apart over ~1s. The thaw
is the short version: cover at 0.38s, out at 2.18s.

The shards are 46 Voronoi cells of the viewport (one seed each, clipped by the
perpendicular bisector against every other seed), so they tile the screen once
with irregular edges instead of a grid of triangles. Each one carries the ice
texture at the right offset, a lit gradient and its own 3D throw.

## Reduced motion

`prefers-reduced-motion` gets the theme and the caps, no overlay, no snow.

## Verified in the browser (Playwright, 1440×900)

- toggle from `/anime`: `html.dark.xmas.xf-caps`, `data-xmas-style=frost`,
  cookie `xmasTheme=1`, `project_r_xmas_theme=1`, `project_r_xmas_style=frost`
- `.xs` at amount 100: `z-index: 45`, `--xs-peak: 1.000`, `--xs-len: 9000ms`,
  background resolving to `/xmas/snow-far.webp` (200)
- two `.xf-cap` elements on the page, using `var(--xf-snow-sm)`
- `/watch/1` after reload: `dark xmas xf-caps`, zero `.xs`, two caps
- reduced motion: `.xs` computes `display: none`

## Snow caps: the site's own CSS branch (2026-12-21)

The caps used to be JS: `xmas-caps.ts` appended `.xf-cap` spans to an invented
selector list (`a.bg-primary`, `button.group.relative`, ...) and the store set
`html.xf-caps` a second after load. Two things went wrong. The selector list was
not the site's, so caps landed on controls the original never caps and missed
the ones it does; and the spans sit inside controls that are `overflow-hidden`
with a `clip-path`, so they were cut away - "sometimes no snow at all".

The original ships both mechanisms in its stylesheet and the CSS one is the
default: `html.xmas[data-xmas-style=frost]:not(.xf-caps)` draws `:before` caps on
exactly three selectors, each with a clip-path override so the cap escapes the
button:

| Selector                                      | Cap                                                             |
| --------------------------------------------- | --------------------------------------------------------------- |
| `.header-cta:before`                          | `top:-9px; right:-3px; left:7px; height:18px`, `var(--xf-snow)` |
| `button.-skew-x-12.overflow-hidden:before`    | `top:-11px; right:0; left:0; height:20px`, `var(--xf-snow)`     |
| `.absolute.top-20.right-4.z-40>button:before` | `top:-10px; height:19px`, `var(--xf-snow-sm)`                   |

`src/lib/xmas-caps.ts` is deleted, the store no longer sets `xf-caps`, and the
hero's two CTAs are `<button>`s like the original's (they were anchors, so the
skew selector never matched them). Measured on a local build with `xmasTheme=1`:
`html` = `dark xmas`, `data-xmas-style=frost`, `.header-cta::before` 18px at
`-9px`, every `button.-skew-x-12` 20px at `-11px` with
`clip-path: inset(-16px 0 0)`, the two carousel arrows 19px at `-10px` with
`var(--xf-snow-sm)`.

The hero also gained the carousel arrows it was missing (`absolute top-20
right-4 z-40 flex gap-2`, `Previous slide` / `Next slide`, 5x5 chevrons in
bordered `bg-black/60` squares); they move one slide and wrap, and the dot row
lost the extra `z-30` the original does not have.

## Correction: the live site runs the JS cap branch, and the HD chips are capped (2026-12-21)

The section above said the store no longer sets `xf-caps`. That is wrong for the
live site. Loading `reanime.cz/watch/...` with `xmasTheme=1` gives
`html` = `dark xmas xf-caps` and three `.xf-cap` elements, so the CSS branch is
off and the caps come from elements the site's own JS appends.

The one that matters for the player is the active server chip:

```html
<button class="server-btn-enhanced cursor-pointer rounded-md border px-5 py-1.5 text-xs
               font-semibold tracking-wide transition duration-200
               border-primary/50 bg-primary text-black shadow-md"
        aria-label="Switch to HD-2 server"
        style="clip-path: inset(-16px 0 0 round 0 0 5.76px 5.76px); overflow: visible;">
  <i class="xf-cap" aria-hidden="true"
     style="top:-8px;height:17px;left:0;right:0;background-image:url('data:image/svg+xml,...')"></i>
  HD-2
</button>
```

The cap SVG is 74x17, a white-to-`#b4d5f4` gradient over a `#08305f` shadow path,
regenerated at the button's measured width. Idle chips get no cap.

The whole row is the enhanced form, not the SSR one: the track is
`flex flex-1 flex-wrap items-center gap-2`, the label is `w-[70px] flex-shrink-0`,
and each chip is content-sized (`px-5 py-1.5 text-xs`, 74x30 for `HD-2`, 84x30 for
`H-SUB`) rather than `flex-1`. That is why a long provider ladder never squashes
the label: the chips wrap onto another line instead.

`src/lib/xmas-snow-cap.ts` holds the artwork (`snowCap(width)`, quotes escaped so
the URI survives a `url('...')`), and the watch page renders the `<i>` on the
active chip when `xmas.enabled`, with the same inline `clip-path`/`overflow` so
the cap is not clipped. Measured live on `ch.4kun.top` with `xmasTheme=1`:
`dark xmas`, chip 74x30, cap `top:-8px;height:17px;width:72` at `-7px` above the
chip, `background-image: url("data:image/svg+xml,...")`; without the cookie the
same chip has no cap and no clip-path.

## The rest of the surface, capped (2026-12-22)

The reference wraps a container in `xmas-caps` and lets one rule reach every
`button` inside it. Three of our primary calls to action are links, so the rule
could never touch them: the landing `Watch now`, its `View Schedule` sibling and
the settings lock's `Sign in`. They opt in with `data-xcap`, and a rule in
`src/app.css` paints the same `--xf-snow` crest (z 30, `top:-9px`, 18px tall,
`-3px` bleed) under `html.xmas[data-xmas-style='frost'] .xmas-caps`. `Filter` sits
in a `<button>` and was already covered.

Measured live with `xmasTheme=1` + `project_r_xmas_*` cookies: all three landing
controls report `content:""`, `height:18px`, background = the snow SVG; the logo
`<img src>` is `/logo-xmas-480.png`; the settings lock link reports the same 18px
crest. With `project_r_xmas_amount=0` the root still carries `xmas` and the frost
look, with no flakes drawn. Screenshots: `docs/parity/xmas-landing-1440.png`,
`xmas-landing-390.png`, `xmas-settings-1440.png`.

Two other gaps closed the same day. Dragging the snow amount to zero no longer
flips the whole theme off — `enabled` and `amount` are independent, so zero snow
is a choice rather than a way to lose the decorations. And `XmasArrival` now
builds its ice and frost textures before the first frame instead of inside the
effect that the phase change triggers, with `will-change: transform, opacity;
backface-visibility: hidden` on the 46 shards, so the swap does not paint a
frame of unstyled panes.
