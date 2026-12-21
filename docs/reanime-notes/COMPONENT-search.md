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

## Captured 2026-12-21 (live reanime.cz, desktop 1440 + mobile 390)

### Active-filter chips

The results column opens with a chip row that only exists while a filter is on:

```html
<div class="mb-3 flex flex-wrap gap-2">
  <button class="chip" type="button">Action ×</button>
  <button class="chip" type="button">TV ×</button>
  <!-- 15 <!----> slots follow: one per filter key, empty ones render nothing -->
</div>
```

```css
.chip { display:inline-flex; align-items:center; gap:5px; padding:4px 14px; border-radius:6px;
        font-size:.75rem; font-weight:500; background:#000; border:1px solid rgba(255,255,255,.15);
        color:var(--primary); transition:background .15s, border-color .15s; cursor:pointer }
.chip:hover { background:rgba(255,255,255,.05); border-color:rgba(255,255,255,.3) }
.chip-exclude { color:rgb(248,113,113); text-decoration:line-through rgba(248,113,113,.6) }
.chip-sort { color:rgba(255,255,255,.6) }
.chip-sort:hover { color:#fff }
```

Measured button: 28 px tall, 78 px wide for `Action ×`, 12 px/500 text, radius 6 px.
The × is a text glyph, not an icon. There is **no trash/clear-all control** in the row:
at 1440 and at 390 the row holds exactly one `button.chip` per active filter.

The trigger that owns the filter takes an active look: `border-primary/50 bg-primary/5` on
top of `rounded-[10px] border border-transparent bg-zinc-900 py-2.5 pr-3 pl-3 text-sm
font-medium text-gray-300`.

### Three-state option toggle (include → exclude → off)

Dropdown checklists are `label` + `input[type=checkbox].custom-checkbox` + span. Clicking
an option once includes it (`checked`), twice excludes it (`indeterminate`, class gains
`is-excluded`), three times clears it. The chip mirrors the state:

| clicks | chip | class | count (`Genres`) |
|--------|------|-------|------------------|
| 1 | `Action ×` | `chip` | 5,773 |
| 2 | `− Action ×` | `chip chip-exclude` | 15,501 |
| 3 | gone | — | 21,274 |

Sidebar sections are single-select `input[type=radio] name="radio-format"` (etc.), not
three-state, and add their own chip (`TV ×`).

### Empty state

Query `zzzqqxxnotarealshow` (and any impossible combo, e.g. that query + `Genres=Action`)
renders, under `0 results found`:

```html
<div class="flex flex-col items-center justify-center py-20">
  <div class="flex flex-col items-center text-center">
    <div class="relative mb-8 h-20 w-20">
      <div class="absolute inset-0 rounded-xl bg-zinc-900"></div>
      <div class="absolute inset-0 flex items-center justify-center">
        <svg class="h-8 w-8 text-primary" … stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </div>
    </div>
    <h3 class="mb-2 text-xl font-semibold text-white/90">No Results Found</h3>
    <p class="mb-6 max-w-[280px] text-sm text-gray-400">We couldn't find any anime that matches your current filters.</p>
    <button class="flex items-center rounded-xl bg-zinc-900 px-4 py-2 text-sm text-gray-300 transition duration-200 hover:bg-zinc-800 hover:text-white">
      <svg class="mr-2 h-4 w-4" … stroke-width="2"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg> Reset Filters
    </button>
  </div>
</div>
```

Button measured: 36 px tall, `oklch(0.21 0.006 285.885)` fill, 10 px radius, 8×16 padding.
The heading is **"No Results Found"**; no surface of the reference says "No matches".

### Result counter tween

`<span class="tabular-nums">N</span> results found` inside
`div.mb-4.text-sm.text-gray-400`. Sampling every 50 ms across a filter change
(21,969 → 5,773) gives 14 distinct values over **≈604 ms**, stepping almost exactly in
step with elapsed time (0.05 progress at 4 % of the duration, 0.45 at 42 %, 0.85 at 83 %),
so the reference counts with a ~600 ms linear interpolation, not an ease-out.

### Filter state model (`sessionStorage["appkit:snapshot"]`)

```json
{"v":1,"qs":"q=attack+on+titan&limit=36&offset=0",
 "filters":{"searchTerm":"attack on titan",
  "selectedGenres":[],"excludedGenres":[],"selectedTags":[],"excludedTags":[],
  "selectedCharacters":[],"excludedCharacters":[],"selectedStaff":[],"excludedStaff":[],
  "selectedStudios":[],"excludedStudios":[],"selectedSeasons":[],"selectedYears":[],
  "selectedTypes":[],"selectedStatuses":[],"selectedSorts":[],"selectedOrigins":[],
  "playableOnly":false,
  "sidebarFilters":{"season":{"expanded":true,"selected":""},"format":{…},"status":{…},
                    "origin":{…},"audio":{…},"rating":{…}},
  "mobileFiltersExpanded":false},
 "results":[…]}
```

Every facet carries an include list and an exclude list, so filters AND together and
`x` and `!x` are both applied. Facet state is **not** mirrored into the URL on the
reference (the address bar stays `/search`; only `q`, `limit`, `offset` appear in `qs`).
