# Home → Latest Episodes (extracted 2026-12-16)

Source: `https://reanime.cz/home` SSR HTML, class strings copied verbatim
(Svelte scoped hashes `c-yufc76` / `c-1744olk` dropped).

## Section header

```html
<section>
  <div class="mb-5 flex items-center justify-between">
    <div class="flex items-center gap-3">
      <div class="h-6 w-1 rounded-full bg-primary"></div>
      <h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">Latest Episodes</h2>
    </div>
    <div class="flex items-center gap-0 sm:gap-4">
      <div class="flex items-center gap-1 text-sm font-medium">
        <button class="rounded px-1 py-0.5 capitalize transition-colors sm:px-2 text-primary">all</button>
        <button class="rounded px-1 py-0.5 capitalize transition-colors sm:px-2 text-gray-400 hover:text-white">sub</button>
        <button class="rounded px-1 py-0.5 capitalize transition-colors sm:px-2 text-gray-400 hover:text-white">dub</button>
      </div>
      <div class="flex items-center gap-1">
        <button class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30" aria-label="Previous latest episodes" disabled>
          <svg class="lucide-icon size-4"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <button class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30" aria-label="Next latest episodes">
          <svg class="lucide-icon size-4"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
    </div>
  </div>
```

Notes: prev is `disabled` on first page; disabled styling is opacity + no pointer
events. Arrows page the grid, they do not scroll.

## Grid

```html
<div class="relative">
  <div class="select-none grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6 transition-opacity duration-500 opacity-100">
    ...12 cards (2 rows of 6 at lg)...
```

`opacity-100` on load; the wrapper fades between pages.

## Card

```html
<a href="/watch/<anime_id>?ep=latest" class="group block hover:-translate-y-1 transition-transform duration-200">
  <div class="relative mb-3 aspect-[3/4] w-full">
    <div class="absolute inset-0 overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
      <div class="absolute inset-0 bg-zinc-800"></div>            <!-- placeholder under the image -->
      <img src="<anilist medium cover>" alt="<title>"
           class="h-full w-full object-cover transition-opacity duration-300 opacity-0" loading="lazy" decoding="async">
      <!-- watchlist, hover on sm+ -->
      <div class="absolute top-1.5 right-1.5 z-30 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-hover:opacity-100">
        <button class="flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black/90" aria-label="Manage Watchlist">
          <svg class="size-4"><use href="#pr-icon-plus"></use></svg>
        </button>
      </div>
      <!-- score + rating, one badge -->
      <span class="absolute top-2 left-2 flex h-5 items-center gap-1.5 rounded-4xl border border-white/10 bg-black/80 px-1.5 text-[10px] font-medium text-white">
        <div class="flex items-center gap-1 border-r border-white/10 pr-1.5">
          <svg class="size-2.5 fill-amber-400 text-amber-400"><use href="#pr-icon-star"></use></svg>
          <span class="translate-y-[0.5px] leading-none tabular-nums">7.5</span>
        </div>
        <span class="translate-y-[0.5px] leading-none text-zinc-300 uppercase">PG-13</span>
      </span>
      <!-- episode availability -->
      <div class="absolute bottom-1.5 left-1.5 flex transition-[bottom]">
        <span class="flex h-5 items-center gap-1.5 rounded border border-white/20 bg-black/90 px-1.5 text-[9px] font-medium text-white">
          <div class="flex items-center gap-1" title="Subbed Episodes">
            <svg class="size-2.5 text-zinc-300"><use href="#pr-icon-subtitles"></use></svg>
            <span class="translate-y-[1px] leading-none tabular-nums">12</span>
          </div>
          <span class="text-white/20">/</span>
          <div class="flex items-center gap-1" title="Dubbed Episodes">
            <svg class="size-2.5 text-zinc-300"><use href="#pr-icon-mic"></use></svg>
            <span class="translate-y-[1px] leading-none tabular-nums">8</span>
          </div>
          <span class="text-white/20">/</span>
          <div class="flex items-center gap-1" title="Total Episodes">
            <svg class="size-2.5 text-zinc-300"><use href="#pr-icon-list-video"></use></svg>
            <span class="translate-y-[1px] leading-none tabular-nums">12</span>
          </div>
        </span>
      </div>
      <!-- play overlay -->
      <div class="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <div class="flex size-12 scale-80 items-center justify-center rounded-full bg-white/90 text-black transition-transform duration-200 group-hover:scale-100">
          <svg class="size-5 fill-current"><use href="#pr-icon-play"></use></svg>
        </div>
      </div>
    </div>
  </div>
  <div class="px-0.5">
    <div class="flex items-center gap-2">
      <span class="size-1.5 shrink-0 rounded-full bg-green-500"></span>
      <div class="min-w-0 flex-1 overflow-hidden">
        <h3 class="py-1 text-[13px] font-medium whitespace-nowrap text-white truncate">Reincarnated as a Sword Season 2</h3>
      </div>
    </div>
    <div class="mt-0.5 flex items-center justify-between gap-2">
      <p class="min-w-0 truncate text-[12px] text-muted-foreground">ONA· 23m</p>
    </div>
  </div>
</a>
```

## Differences that existed in our build

- Arrows scrolled a grid (`scrollBy`) instead of paging; no disabled states.
- `sm:grid-cols-3` where upstream goes `sm:grid-cols-4 md:grid-cols-5`; no
  `select-none` or opacity transition.
- Card was missing the watchlist button, the play overlay, the rating half of
  the score badge and the sub/dub/total badge; it had an invented progress bar
  and an `EP n` chip instead.
- Title was `text-zinc-200` with a hover colour change and no green airing dot;
  upstream is `text-white`, `py-1`, no hover colour, dot in its own flex row.
