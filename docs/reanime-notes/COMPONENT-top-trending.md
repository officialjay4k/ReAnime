# Home → Top Trending panel (extracted 2026-12-16)

Hydrated DOM from `https://reanime.cz/home` plus the site's own CSS
(`nodes_26.*.css`, `ScheduleWidget.*.css`) — already vendored verbatim into
`src/lib/vendor/`.

## Shell

```html
<div class="hud-panel min-h-[500px]">
  <span class="hud-corner hud-corner-tl"></span>
  <span class="hud-corner hud-corner-br"></span>
  <span class="hud-vents"></span>
  <div class="relative z-[1]"> … </div>
</div>
```

`.hud-panel`: radius 12px, 1px `rgba(255,255,255,.055)` border, padding 1rem,
background = repeating 1px diagonal hatch over a `#101118 → #0b0c11 → #07080c`
160deg gradient, shadow `0 16px 40px -18px #000000e6`.

## Header

```html
<div class="top-head">
  <h2 class="pb-3 text-xl font-bold tracking-tight text-white/90">Top Trending</h2>
  <div class="flex">
    <button class="top-tab is-active">Day</button>
    <button class="top-tab">Week</button>
    <button class="top-tab">Month</button>
  </div>
</div>
```

`.top-head` is a flex row, bottom-aligned, with a 1px hairline and a skewed
72px gradient rule; `.top-tab` is 0.7rem/700/uppercase/0.08em tracking, `#6d727c`,
active `var(--primary)` with a skewed 2px underline.

## Row (one per rank, 10 rows, `space-y-3`)

`<button class="group relative h-[100px] w-full overflow-hidden rounded-xl border border-white/5 bg-[#0a0a0a] text-left transition duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:translate-x-2 hover:-translate-y-0.5 hover:border-white/20" style="--hover-color: <anilist cover colour>">`

Layers, back to front:

1. `absolute inset-0 z-0 opacity-0 group-hover:opacity-100` with
   `box-shadow: inset 40px 0 80px -40px var(--hover-color)`.
2. Banner `<img class="fx-faint-img absolute inset-0 z-0 h-full w-full object-cover opacity-20 mix-blend-screen grayscale-[0.8] … group-hover:scale-110 group-hover:opacity-70 group-hover:grayscale-0">`.
3. `bg-gradient-to-r from-[#0a0a0a] via-[#0a0a0a]/90 to-transparent`.
4. `bg-gradient-to-t from-[#0a0a0a] via-transparent to-transparent`.
5. Left accent bar `absolute top-0 bottom-0 left-0 z-10 w-1.5 bg-[var(--hover-color)] opacity-0 shadow-[0_0_20px_var(--hover-color)] group-hover:opacity-100`.
6. Content row `relative z-10 flex h-full items-center px-4`:
   - rank block `relative flex w-12 shrink-0 items-center justify-center` with a
     ghost numeral (`text-[80px] font-black italic opacity-10`, `-webkit-text-stroke: 2px var(--hover-color)`, `color: transparent`) behind a solid
     `text-3xl font-black text-white italic drop-shadow-md` numeral.
   - `ml-5 flex min-w-0 flex-1 flex-col justify-center gap-1.5`: title
     (`line-clamp-1 text-[15px] font-bold text-white/90`) then a
     `flex flex-wrap items-center gap-2.5 text-xs font-semibold` meta row —
     gold star `#FFD700` + score, format in `text-white/50`, then one chip
     `rounded bg-white/5 px-1.5 py-0.5 text-[10px]` holding
     subtitles / mic / list-video counts separated by `text-white/20` slashes,
     with `title="Subbed|Dubbed|Total Episodes"`.
   - play affordance `flex h-10 w-10 shrink-0 translate-x-4 … rounded-full bg-white/10 opacity-0 backdrop-blur-md … group-hover:translate-x-0 group-hover:opacity-100`
     containing the filled triangle `M8 5v14l11-7z`.

Rows are `<button>`s; they route on click, so ours does `goto('/anime/<id>')`.

## Gaps left in our build

- Episode counts come from the catalogue; entries with `episodes: 0` (ONE PIECE,
  Black Clover S2) render `0 / 0 / 1`. Upstream has real counts — needs an
  AniList backfill.
- Banners use AniList `banner_image`; upstream uses TMDB `w780` stills.
