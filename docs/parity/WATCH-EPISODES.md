## 2026-12-21: episode panel measured against the reference

Every value below was read from the live sites with Playwright, not estimated.

**Card (list view).** `.ep-card` 10 px radius, black fill, `margin-bottom: 8px`, 94.9 px tall at
a 366 px panel. `.ep-inner` padding `9.6px 11.2px`, gap `11.2px`. `.ep-thumb` 112×63, 7 px
radius, `rgb(10,10,12)`, thumbnail drawn at `opacity: .8` and `1` on hover. Title 13 px/700,
description 12 px/400 in `rgb(139,146,158)` clamped to two lines, footer `padding-top: 5.6px`.
Colours match to the value: idle title `rgb(229,231,235)`, episode number and description
`rgb(139,146,158)`, air date `rgb(125,133,149)`, playing title and number the primary green,
idle border `white/6`, playing border `primary/30`. The play chip is `32×32`, `rgba(0,0,0,.72)`,
`1px white/18`, corner clip `polygon(20% 0,100% 0,100% 80%,80% 100%,0 100%,0 20%)`, hidden
until hover except on the playing card. A diff of twenty computed properties across the idle
and playing card returned no differences.

**Grid (default view).** Cells are `h-10`, `text-[12px] font-bold tracking-widest`, corner
clip `polygon(10px 0,…)`, with two 4 px corner ticks. Idle `border-white/[0.06] bg-black
text-zinc-400`, playing `bg-primary text-black` with a `white/50` border and no glow, filler
`border-amber-500/40 bg-amber-500/10 text-amber-300` and no stagger. Columns follow the
reference ladder: 5 / 6 / 7 / 8 / 9 / 10 at 0 / 40 / 48 / 64 / 80 / 96 rem, container
`max-h-[26rem]` until `lg`.

The ladder needed its own rule. The generated sheet defines the base `grid-cols-*` unlayered
and the responsive variants inside `@layer utilities`, so the base won at every width and the
panel stayed five columns wide; `.ep-grid` in `episodes.css` now owns the columns.

**Header.** `h2` "Episodes" (`text-lg font-medium xl:text-xl`), count chip
`border-white/[0.07] bg-white/[0.05] px-2 py-0.5 text-xs font-semibold text-white/70`, range
button `1-100` with a rotating chevron. The reference keeps the range button visible while a
search runs; so do we.

**Search.** Matches the episode number *and* the title, case-insensitively, and caps the
result at 100 cards — `luffy` returns 100 rows ending on episode 688 upstream and here,
`12` returns 32, `zzz` returns none.

**Empty state.** Cloned from the reference: 64 px circle with a magnifier, "No episodes
found", "Try searching with different keywords", and a `bg-primary/20` "Clear search" button
that clears the query.

**Spoiler shield.** One click blurs every description with `filter: blur(4px)` and
`user-select: none` — 61 of 61 cards on One Piece, same count as upstream.

**Preferences.** View (list/grid), shield state and the per-title audio filter are written to
cookies (`episodeView`, `spoilerMode`, `epAudio:<id>`) with a one-year lifetime and
`SameSite=Lax`, so a reload keeps the panel exactly as it was left.

**Two deliberate deviations.**

- On touch input the grid cells are 44 px tall instead of 40. `src/app.css` grows every
  control to a 44 px target under `(pointer: coarse)` for WCAG 2.5.8; the reference ships 40.
  A mouse or trackpad sees the reference height.
- `rounded-lg` resolves to 7.2 px upstream (their theme scales `--radius-lg` to `.45rem`) and
  to 8 px here. The search field and the "Clear search" button are pinned to 7.2 px; the
  token itself is left alone so the rest of the app keeps its audited radii.

**Timing.** Cold load of `/watch/one-piece-xamk74?ep=1&lang=dub`: first byte at 370 ms,
episode panel present in the DOM at 574 ms, with the sub/dub and HD chips in the server-rendered
document.

## The All / Sub / Dub filter is series-level, and it really does filter

Probed on the live site with `scripts/ref-episode-filter.mjs` (signed in, 1440):

| title | subbed | dubbed | All | Sub | Dub |
| --- | --- | --- | --- | --- | --- |
| `attack-on-titan-season-3-d5sm7p` | 12 | 12 | 12 cards | 12 | 12 |
| `a-certain-magical-index-uu4ha4` | 25 | 24 | 25 | 25 | 25 |
| `saekano-…-kv82k3` | 12 | 0 | 12 | 12 | **0** |

So the buttons are not decoration: a series with no dub at all hides every episode
when Dub is lit, and one with a partial dub still shows the whole list, because the
decision is made per series and not per episode. The header count stays at the
series total (`Episodes 12`) whichever button is lit.

The empty state is shared with the search-empty state and differs only in copy and
button:

```html
<div class="col-span-full flex flex-col items-center justify-center py-8 text-center">
  <div class="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-zinc-800/30">…magnifier…</div>
  <h3 class="mb-2 text-lg font-medium text-white">No episodes found</h3>
  <p class="mb-4 text-sm text-zinc-400">No dubbed episodes yet</p>
  <button class="rounded-lg bg-primary/20 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/30">Show all episodes</button>
</div>
```

| cause | detail line | button |
| --- | --- | --- |
| audio missing | `No dubbed episodes yet` / `No subbed episodes yet` | `Show all episodes` |
| search | `Try searching with different keywords` | `Clear search` |

Ours now does the same. Availability comes from `/api/v1/stream/availability`
(provider episode counts) with the episode flags and the series `subbed` figure as
fallbacks; `src/lib/utils/episode-audio.ts` holds the rule and
`tests/episode-audio.test.ts` pins it. Verified on our build: a sub-only series
(`ace-of-the-diamond-q827f6`, 11 episodes) shows 11 / 11 / 0 under All / Sub / Dub
with the reset button restoring 11, and a dubbed series
(`frieren-beyond-journey-s-end-yw2a3j`, 28) shows 28 under all three.

Differences left: the header's third empty-state cause (an episode *range* with
nothing in it) does not exist upstream because the range menu was never extracted;
our copy for it (`Nothing in this block of episodes` / `Show every episode`) is our
own wording.

## Episode panel motion, measured rather than guessed

Read out of `element.getAnimations()` on the live page at 1440 and saved under
`docs/reanime-notes/extract-2026-12-21/episodes/`:

| view | animation | duration | delay | easing | keyframes |
| --- | --- | --- | --- | --- | --- |
| list (`ep-collapse`) | `ep-slide-in` | 350 ms | 40 ms + 30 ms × index | `cubic-bezier(0.16, 1, 0.3, 1)` | `translate(12px)`, opacity 0 → `translate(0)`, opacity 1 |
| boxes (`episode-grid-stagger`) | `ep-grid-pop` | 300 ms | 40 ms + 30 ms × index | `cubic-bezier(0.175, 0.885, 0.32, 1.275)` | `scale(0.85)`, opacity 0 → `scale(1)`, opacity 1 |

Both fill `backwards`. The box hover is a shadow lift, not a transform:
`box-shadow: rgba(0, 0, 0, 0.55) 0px 10px 26px`, border `primary/40`, text white,
with `transition: transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275),
box-shadow 0.2s, background-color 0.2s, border-color 0.2s, color 0.2s`. A list
row transitions only `border-color`, `box-shadow` and `opacity` at 0.2 s.

The wrapper's own transition is `grid-template-rows 0.3s, opacity 0.25s,
visibility linear`, which is what animates a row opening and closing.

Two details worth keeping: the reference drops `episode-stagger` from the row
class list after the entrance has played (a re-range visit shows plain
`ep-collapse`), and the box view's orange filler cell is `border border-amber-500/40
bg-amber-500/10 text-amber-300` with `hover:border-amber-400/70 hover:bg-amber-500/20
hover:text-amber-200`, which is what our grid already renders for a
`filler` episode (Naruto episode 157 on both sites).

Ours previously had the keyframes and the delays, but nothing applied them in the
box view and `grid-ep-hover` had no rules at all, so boxes appeared statically and
had no hover lift. Both are wired now, with a `prefers-reduced-motion` escape that
drops the entrance and the hover transition. Verified by reading the same
`getAnimations()` values back on our build: identical names, durations, delays,
fills and keyframes, and the hover shadow computes to
`rgba(0, 0, 0, 0.55) 0px 10px 26px 0px`.
