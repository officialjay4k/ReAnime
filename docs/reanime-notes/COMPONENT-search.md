# `/search` (extracted 2026-12-16)

Measured against `https://reanime.cz/search` at 1440x1200 with a logged-out session.

## Page skeleton

```
main.min-h-screen.bg-black.text-white
  h1.sr-only "Search anime on Re:ANIME"
  div.min-h-screen.xl:ml-1.5
    div.mt-3.border-b...lg:hidden          <- mobile filter block (dropdown trio)
    div.flex.h-full.w-full.flex-col
      div.hidden.items-end.gap-6.border-b.border-gray-800/50.p-4.lg:flex   (197px)
      div.mt-6.flex.h-full.w-full.flex-row.gap-6.px-4                      (2056px)
```

## Filter header (desktop, 197px tall)

`div.grid.min-w-0.flex-1.grid-cols-[repeat(auto-fill,minmax(200px,1fr))].gap-x-6.gap-y-4`
with, in order: Search, Genres, Year, Tags, Character, Staff, Studio. Each cell is
`div.relative.min-w-0` (237x74) containing

```
div.mb-1.text-lg.font-semibold            label
button.dropdown-button.flex.w-full.items-center.justify-between
      .rounded-[10px].border.border-transparent.bg-zinc-900
      .py-2.5.pr-3.pl-3.text-sm.font-medium.text-gray-300
      .transition.duration-200.hover:bg-zinc-800   (237x42)
  span.mr-0.5.line-clamp-1  "Any"
  svg 14x14 chevron
```

The Search cell swaps the button for `form.relative.rounded-xl` +
`input.search-input.block.w-full.rounded-xl.bg-zinc-900.px-4.py-2.5.ps-10.text-sm.font-medium.text-white/90.placeholder-gray-400`
(237x40) with a magnifier pinned at `ps-3`.

The mobile variant (`lg:hidden`) swaps in `div.grid.grid-cols-2.gap-x-3.gap-y-4`
with labelled dropdowns and a three-way `Apply / Reset / Expand` control
(`div.flex.h-[42px]...divide-x.divide-white/5.rounded-lg.border.bg-[#111]` with
`text-[11px]` captions above each third).

## Left filter column (220px)

`div.hidden.min-w-[220px].flex-col.gap-4.lg:flex` of `sidebar-section`s:

```
div.sidebar-section.rounded-xl.border.border-white/[0.08].bg-white/[0.03]
    .px-4.py-2.backdrop-blur-sm.transition.duration-200
    .hover:border-white/[0.15].hover:bg-white/[0.06]
  button.flex.w-full.items-center.justify-between.text-lg.font-semibold  (aria-expanded)
    Season <svg class="... -rotate-90" 18x18>
  div.mt-3 > ul.mb-1.space-y-2.pt-0.5
    li > label.group.flex.cursor-pointer.items-center.space-x-3
      input.custom-radio.h-4.w-4... + span.text-sm.font-medium.text-gray-300
```

Sections and their collapsed-open heights: Season 168, Format 224, Status 168,
Origin 168, Audio 140, Rating 224, Sort by 140. Options:

- Season: Winter, Spring, Summer, Fall
- Format: TV, Movie, Special, OVA, ONA, Music
- Status: Finished, Releasing, Not Yet Released, Cancelled
- Origin: Japan, China, Korea, Taiwan (and more)
- Audio: Subbed, Dubbed, Both
- Rating (age): G, PG, PG-13, R-17+, R+, RX
- Sort by: Popularity, Trending, Average Score, Newest, Title

## Results

`div.mb-5.h-full.w-full` → `h2.sr-only "Results"` → `div.mb-4.text-sm.text-gray-400`
holding `<span class="tabular-nums">21,261</span> results found`, then

```
div.grid.grid-cols-2.gap-4
    sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))]
    md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]
    xl:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]
```

36 cards at 1440, card 167.3x282.6, column step 183.

## Our parity

Everything above is met by `src/routes/search/+page.svelte`: same 7-cell header,
the same seven `sidebar-section`s at the same heights, 220px column, same grid
formula, same card size and column step. Two open deltas:

- result count reads `223 results found` because our catalogue is 223 titles
  (upstream indexes AniList live, 21,261).
- the results column is 12px shorter overall (2056 vs 2044) — cosmetic, in the
  pagination/footer strip of the results pane.
