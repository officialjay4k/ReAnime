# Home vs reanime.cz/home — measured 2026-12-16, 1440x900

Measured with the same probe on both sites (`getBoundingClientRect` + computed styles):

| probe | reanime | ours |
|---|---|---|
| `main` padding L/R | 64 / 24 | 64 / 24 |
| hero section rect | 64,0 1366x630 | 64,0 1366x630 |
| hero inner padding | (identical) | (identical) |
| hero classes | `sb-bleed h-[calc(70vh_/_var(--vz))]…` | same |
| carousel dot count | 10 | 10 |
| first section after hero | `grid grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-12`, y 662, pad `0 24px` | same |
| grid template | 12 x 87.83px, gap 24px | same |
| first column card box | 88,662 983x2707 | 88,662 983x2464 |

So the frame — content column, hero box, bleed, dot row, section grid and gaps — is pixel-identical.
The height difference (243px) is row content, not layout: our rows have fewer items/thinner cards.

## Remaining differences

1. **Hero title art.** Upstream renders a transparent TMDB logo png
   (`https://image.tmdb.org/t/p/w500/…png`). We render the text fallback (`text-2xl … lg:text-5xl font-black`).
   `src/lib/server/api.ts` now exposes `titleLogo()` which uses `TMDB_API_KEY` when present; the hero
   renders `<img>` when a slide carries `logo`. Without the key (current deploy) it falls back to text.
2. **Event overlay.** Upstream shows the seasonal "CHRISTMAS LOOK — TRY IT" promo card with
   prev/next arrows in the top-right, and snow. That is the `XmasSwitchOverlay` / `XmasSnow`
   components (CSS already vendored); the promo card markup is still to be ported.
3. Row item counts: upstream `Latest Episodes` row is taller (7 rows vs 6) because more episodes are
   seeded in that window.

## Sidebar animation parity (probe of computed styles)

| element | upstream | ours |
|---|---|---|
| `.sb` | `transform .34s cubic-bezier(.22,.9,.25,1)` | identical |
| `.sb-marker` | `transform .46s cubic-bezier(.34,1.3,.64,1), opacity .18s` | identical |
| `.sb-marker::before` | `0.46s cubic-bezier(.34,1.3,.64,1) c-1ivvt36-sb-bar-settle-a` | identical |
| `.sb-item` | `color .16s, background-color .16s` | identical |
| `.sb-item svg` | `transform .26s cubic-bezier(.34,1.56,.64,1)` | identical |
| `.sb-item::after` (tooltip) | `opacity .14s, transform .22s cubic-bezier(.34,1.56,.64,1)`, content `"Home"` | identical |
| `.sb-more` | `grid-template-rows .28s cubic-bezier(.65,0,.35,1) .06s`, rows 0px | identical |
| `.sbt` (restore tab) | `-8,410 40x80`, `transform .3s cubic-bezier(.22,.9,.25,1), color .16s, background-color .16s` | identical |
| restore slide-in | `sb … is-entering is-ready`, animation `c-1ivvt36-sb-slide-in .34s` | same class + animation |

Keyframes vendored verbatim: `c-1ivvt36-sb-slide-in { from translate(-100%) }`,
`c-1ivvt36-sb-bar-settle-a|b { 0%,to scaleY(1); 35% scaleY(1.7) }`, `c-n9499g-sbt-in`.
Motion state machine copied from the chunk: marker `is-tracking` rAF loop 340 ms on route/accordion
change (120 ms on list length change), `glide-b` toggling between the two settle keyframes,
scroll-driven `--sb-bg` opacity `min(scrollY/150,1)`, `More` accordion `--i` stagger
`60ms + i*40ms` in / `(4-i)*22ms` out, tooltip delay 80 ms.

## Round 2 (after rebuild)

- row grids now use upstream's exact classes: `select-none grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6 transition-opacity duration-500 opacity-100 c-1744olk`
- content column breakpoint corrected: `lg:grid-cols-12` (was `md:`)
- row headings: `relative inline-flex items-center text-xl font-bold text-white sm:text-2xl` (24px) — matches
- `Top Posts` heading: `pb-3 text-xl font-bold tracking-tight text-white/90` (20px, was 18px) — matches
- `Continue Watching` is now rendered only when the viewer has progress (upstream does not show it for guests); section order for guests is `Latest Episodes, New on Site, Upcoming, Top Trending, Top Posts` — identical to upstream
- hero carousel: 10 slides / 10 dots; dot markup identical (`group flex h-6 items-center px-2` > `span.block.h-1.5.rounded-full.bg-white/30.transition-[width,background-color].duration-300`)
- card: `group block hover:-translate-y-1 transition-transform duration-200 c-yufc76`, box 150x260, poster 150x201, `object-fit: cover`, `transition: opacity .3s cubic-bezier(.4,0,.2,1)`, title `H3 13px/500 lh 19.5px` at +16px inset — identical
