# Rank tag (ug000024)

The badge drawn after a member's name: a ring that carries the level number,
one orbit particle per colour in the tier's palette, and the tier name in
uppercase. Reference source for every number below:

- markup and props: `assets/immutable/chunks/BT_yPCHA.js` (component `RankTag`)
- styles: `assets/immutable/assets/RankTag.CniCcU_k.css` (4.8 kB, copied verbatim, de-scoped)
- tier table: `assets/immutable/chunks/CBqDP2jE.js` (`id`, `label`, `badgeBg`,
  `badgeText`, `cardBorder`, `cardBg`, `cardShadow`, `accentBg`, `accentText`,
  `nameTrophyClass`, `progressClass`, `colorHex`, and the level → tier ladder
  `basic 1, bronze 10, silver 20, gold 30, platinum 40, emerald 50, ruby 60,
  diamond 70, radiant 80, eternal 100`)
- per-tier SVG art: the `Z` map in `BT_yPCHA.js`
- orbit list with tilt and angle: `w1` in `BT_yPCHA.js`
  (`bronze -18/0`, `silver -18/0 + -18/180`, `platinum 22/0`,
  `emerald 22/0 + 22/180`, `ruby 0/0`, `diamond 0/0 + 0/180`)
- Radiant halo: `_1` (a 14-unit radial gradient sweep over a spiral path)
- Eternal poster: `/ranks/eternal-poster.webp`, copied to `static/ranks/`

## What the reference actually renders

```html
<span class="rt rt-platinum rt-on" style="--rt-c: #14b8a6; --rt-d: -8100ms;"
      title="Platinum rank · Level 44" aria-label="Platinum rank · Level 44">
  <span class="rt-w">
    <span class="rt-gx">…</span>            <!-- radiant only -->
    <svg viewBox="0 0 30 24">…</svg>
    <span class="rt-lv">44</span>
    <span class="rt-o" style="--tilt: 22deg"><b style="--x;--y;--ph"></b></span>
  </span>
  <span class="rt-n">Platinum</span>
</span>
```

`size` defaults to `sm` (10 px); `xs` is 9 px and `md` 11 px. The tier name is
drawn by default — the reference's badge is 50–76 px wide and 20 px tall, and
its feed passes no size override.

## What we ship

`src/lib/components/RankTag.svelte` now carries the same structure, the same
stylesheet, the same art, the same orbit list and the same default size. The
community page's hand-rolled copy of the badge (a lone `<circle>` with a level
number, driven by `author_rt_*` fields from the API) is gone; every badge on
every page comes from the one component.

Not copied: the live Eternal canvas (`rt-bh` + `rt-live`, a separate chunk that
paints the poster on a canvas). We render the poster still through the same
`.rt-bh` rule and never add `rt-live`. Eternal is reachable only at level 100,
which no real account has, so the difference is unobservable in production.

## Measurements on the live worker

`node scripts/audit-rank-ug24.mjs https://ch.4kun.top …` → **16/16**

| Check | Result |
| --- | --- |
| badge renders at 1440 and 390 | yes |
| ring is the reference's SVG art | `circle` (Basic) |
| no leftover CSS ring layer | `.rt-ring` count 0 |
| badge size | 54.2 × 20 px (reference 50.5 × 20 at Ruby) |
| animation inside the badge | `none` at Basic (no orbit particles) |
| six scroll frames | identical box, identical SVG markup |
| mobile horizontal overflow | −10 px |

Shots: `ug24-badge-desktop.png`, `ug24-badge-mobile.png`,
`ug24-community-desktop.png`, `ug24-community-mobile.png`,
`ug24-ref-badge.png` (reference element), `ug24-badge-pair.png` (reference Ruby
68 beside our Basic 4 — same ring, spacing, uppercase label and tier colours).

## Defect this card fixed

The component had been rewritten with the reference art but without its
stylesheet, so the `<svg>` fell back to the browser default 300 × 150 box: the
community list painted a 105 px empty circle next to the author name and pushed
`4 Basic` onto its own line. See the first screenshot in this folder's history
(`ug24-community-desktop.png` at `f61e549` versus now).
