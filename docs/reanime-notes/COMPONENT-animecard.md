# Poster card (`a.group.block.hover:-translate-y-1`, extracted 2026-12-16)

167.3x282.6 at the `xl` grid, poster `aspect-[3/4]` in
`absolute inset-0 overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]`.

Layers:

1. `img.h-full.w-full.object-cover` — upstream serves TMDB `w780` posters; we serve
   AniList `large` covers (no TMDB key yet).
2. Watchlist button `absolute top-1.5 right-1.5 z-30 ... sm:opacity-0 sm:group-hover:opacity-100`,
   `flex size-7 rounded-full bg-black/70`, `aria-label="Manage Watchlist"`.
3. Score badge `absolute top-2 left-2 flex h-5 items-center gap-1.5 rounded-4xl
   border-white/10 bg-black/80 px-1.5 text-[10px]` — star `size-2.5 fill-amber-400`,
   score in `tabular-nums`, then a `border-r border-white/10 pr-1.5` divider and the
   certificate in `text-zinc-300 uppercase` (`R-17+`, `PG-13`).
4. Episode badge `absolute bottom-1.5 left-1.5 ... rounded border-white/20 bg-black/90
   px-1.5 text-[9px]` with subtitles / mic / list-video counters separated by
   `text-white/20` slashes and `title="Subbed|Dubbed|Total Episodes"`.
5. Hover scrim `absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100` with a
   `size-12 rounded-full bg-white/90 text-black scale-80 → scale-100` play disc.

Title block `div.px-0.5`: a `size-1.5 rounded-full bg-zinc-500` dot (green when the show
is releasing) + `h3.py-1.text-[13px].font-medium.text-white.truncate`, then
`p.mt-0.5.text-[12px].text-muted-foreground` with `TV· 24m`.
