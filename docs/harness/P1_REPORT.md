# P1 extraction queue

Each item: what the reference does, measured from the live site on 2026-12-16,
and what changed here. Raw measurements live in `docs/reanime-notes/p1/`.

## 1. Carousel — the same shelf, and the same truncation

**Reference.** The hero title is `mb-4 line-clamp-1 text-2xl leading-tight font-bold
text-white sm:text-4xl lg:text-5xl` — one line at every width, 60 px tall at 1440
with a 48 px font, and the clamp's own ellipsis when the title runs long. Rail
cards use `py-1 text-[13px] font-medium whitespace-nowrap text-white truncate`
(`text-overflow: ellipsis`, measured at 132 px).

The shelf itself is AniList's trending shelf of currently releasing shows. Their
`GET /api/v1/top/anime?period=today&limit=10` opens with **Black Clover Season 2**
(popularity 121598), then ONE PIECE, Black Clover, The Apothecary Diaries Season 3,
Overgeared. AniList `Page.media(type:ANIME, status:RELEASING, sort:TRENDING_DESC)`
returns Black Clover Season 2 first at popularity 122092 — the same show, the same
order, the numbers drifting only as AniList's counters move. `period=week|month|all`
return the same shelf with rank 3 swapping, so one live query serves all four.

**This build.** `src/lib/server/top-live.ts` asks that query once a minute (30 rows,
60 s cache, 5 s timeout) and maps it to the card shape; `/api/v1/top/anime` serves
it and only falls back to the local ranking when AniList cannot answer. The hero
title now carries the reference's class string verbatim. Verified: our `/home` hero
opens with the same ten titles in the same order, one line tall at 390 px.

The ids the shelf mints are `slug-<base36 id padded to 6>`, the shape the detail
resolver already strips, so every slide opens. `/anime/<id>` used to 404 on any slug
the mirror had not captured; it now resolves through AniList and only 404s when the
resolver finds nothing (checked both ways).

## 4. Leaderboard — the vote counter and the range menu

**Reference.** Signed out, tapping a comment's dislike does nothing: the counter
stays at `0 dislikes` on every tap. The range menu is
`rs-menu absolute top-full left-1/2 z-50 mt-2 flex w-max min-w-[10rem] origin-top
-translate-x-1/2 flex-col animate-in fade-in-0 zoom-in-95 slide-in-from-top-1
duration-150`, and each row is
`rs-item flex items-center gap-2.5 px-3 py-2 text-left font-mono text-[.68rem]
tracking-widest uppercase` with a `<span class="rs-mark">` marker; the current row
adds `rs-active` and `aria-selected="true"`.

**This build.** The vote was optimistic and its rollback read the already-bumped
values, so each signed-out tap added one forever. The server owns both counters
now: a refused request leaves them alone. The menu markup carries the reference's
class strings and marker. Verified: three taps hold at `0 dislikes`, and the open
menu reads `Today / This Week (aria-selected) / This Month` with the reference's
classes.

## 6. Header — language switch, JP fallback, scroll fade

**Reference.** The switch is one `<button class="title-lang" aria-pressed>` with a
`.title-lang-thumb` behind two `.title-lang-opt` spans. The thumb is
`position: absolute; left: 2px; width: calc(50% - 2px)` and moves with
`.title-lang-thumb.is-jp { transform: translate(100%) }` over
`transform .25s cubic-bezier(.2,.8,.2,1)`. The active label is `#fff`, the other
`#9ca3af` (`#d1d5db` on hover).

The bar does not flip a switch on scroll — it ramps. With `p = min(1, scrollY / 150)`,
sampled at y = 1, 8, 20, 60, 200:

| scrollY | black layer | side gradients | `--hdr-line` |
| --- | --- | --- | --- |
| 0 | 0 | 1 | `rgba(255,255,255,0)` |
| 20 | 0.1333 | 0.8667 | alpha 0.00667 |
| 60 | 0.4 | 0.6 | alpha 0.02 |
| 150 | 1 | 0 | alpha 0.05 |

All three are inline styles with `transition-duration: 0s`, so the ramp is the
only animation.

**This build.** `depth` replaces the old boolean, and the three styles read
`depth`, `1 - depth` and `0.05 * depth`; the thumb gets `class:is-jp`. Verified in
the browser: 0 → 0.1333 → 0.4 → 1 and `matrix(1,0,0,1,29.6,0)` after the click.

**JP "Untitled".** `titleOf()` returned `title.romaji` with no fallback, so any
title without a romaji rendered "Untitled". Both modes now walk one chain —
`romaji, user_preferred, english, native` for JP and
`english, user_preferred, romaji, native` for EN — and only fall back to the
placeholder if every field is empty.
