# Watch page — provider row: dub badge, horizontal scroll, stable list

Reference: `https://reanime.cz/watch/one-piece-xamk74?ep=1` at 1440, read 2026-12-22.

The reference's servers card, verbatim from the live DOM:

```
SUB:  HD-2  HD-1
DUB:  HD-2  HD-1
```

Slot numbers restart per audio track: `HD-2` in the SUB row and `HD-2` in the DUB row are two
different playlists that happen to hold the same slot. That is the reference's own scheme, not a
duplicate, and our card keeps it.

## What was wrong here

- The card drew a fixed eight-slot ladder before any provider answered. Both rows therefore
  showed the same eight invented buttons, which read as the same row twice, and a track with no
  source still looked full.
- The document's pinned rows carried the sub answer under the dub key. The DUB row was a literal
  copy of the SUB row (same `hls`), and `resolveLang('dub')` treated that copy as an answer and
  returned early — the dub was never searched for, even with `?lang=dub`.
- One provider (ReAnime) serves the sub encode for the dub key as well, so a real answer could
  still put the same playlist on two buttons.

## What the card does now

- Buttons are only sources a provider named. A track with nothing behind it is not drawn, the way
  the reference drops a row it cannot fill; a track still being asked shows a single
  `Resolving…` pill instead of invented slots.
- `dedupeTracks` drops any row repeating a playlist already on the card, from the pins and from
  the merged list. No two buttons in the card play the same file.
- `providerOptions` keeps one button per slot and provider, so an answer that repeats itself
  cannot double a chip.
- The dub row is never gated on the badge and never prints "no dub": the dub search runs whether
  or not the episode carries one.
- `publishRows` still merges answers monotonically, so a row can gain buttons and never lose them.

## Measured live

Live build `40da7d3`, read 2026-12-22.

`GET /api/v1/watch/one-piece-xamk74` — 2 rows, 2 distinct playlists:

```
sub | ReAnime   | reanime | fetch8.flixcloud.cc/_v8/X26L-…/master.m3u8
sub | ReAnime 2 | reanime | fetch9.flixcloud.cc/_v7/9e1ecb9f-…/master.m3u8
```

The dub pair the endpoint used to carry was those same two files under the dub key; it is gone.

`GET /api/v1/watch/another-rrbqmz` — 4 rows, 4 distinct playlists, and its dub is a real dub:

```
sub | MMani R-HD   | mmani   | play.anien.top/hls/mmani3/…
sub | MMani SR     | mmani   | play.anien.top/hls/mmani3/…
dub | Vidstream-2  | anikoto | fetch1.nexabloom.top/anime/fe51510c…/92acb0d6…/master.m3u8
dub | VidPlay      | anikoto | fetch1.nexabloom.top/anime/fe51510c…/…
```

Watch page, `one-piece-xamk74?ep=1`, badges `SUB 1180` and `DUB 1164`:

| viewport | SUB chips | DUB chips | resolve calls | row scroll |
| --- | --- | --- | --- | --- |
| 1440 | HD-2, HD-1, HD-3, HD-6 | HD-3, HD-6 | `lang=sub`, then `lang=dub` ×4 | fits |
| 390 | same | same | same | 321 / 250, scrolls |

Picking `DUB HD-3 (anikoto)` plays `fetch1.nexabloom.top/anime/f899139d…/master.m3u8`; picking the
sub chip plays `play.anien.top`. On `another-rrbqmz`, picking `DUB HD-2 (anikoto)` plays
`fetch1.nexabloom.top/…/92acb0d6…/master.m3u8` while the sub plays `play.anien.top/hls/mmani3/…`:
different file, so the dub chip is not the sub in disguise.

Screenshots: `watch-providers-onepiece-1440.png`, `-onepiece-390.png`, `-another-1440.png`,
`-another-390.png`.

## Why the row used to change under the viewer (fixed in `53fcdb3`)

The menu was built from two answers of different sizes: the document carried whatever the
resolve pin held, and the page's own `all=1` sweep added the providers that pin did not have.
Three separate faults fed that:

1. **A fast answer was pinned as if it were the menu.** `resolve?fast=1` answers with the first
   provider, and that two-row answer was written to the pin, so every later document shipped two
   chips and the sweep added the rest at ~6 s.
2. **The pin write was not awaited.** `void writePin(…)` is cancelled when the isolate answers, so
   whether the fuller sweep ever reached the store was a coin toss.
3. **The document read the colo's copy of the pin, not the row.** A ten-minute edge copy in one
   colo disagreed with a pin another colo had just written, and a pin read that missed its 900 ms
   deadline shipped a document with the dub rows and none of the sub.

Now: a fuller sweep replaces a thinner pin, the write is awaited, and the document reads the row
(falling back to the colo copy only when the row is slow), so the chips are in the first paint.

A dub ask also no longer keeps a pin that is the sub in disguise: the dub path reads the sub's
playlists (owned rows, the sub pin, or a fast sub sweep) and drops every dub row that matches one,
drops a pin that is nothing but matches, and dedupes what it returns. `one-piece-xamk74` is the
case that exposed it — `reanime` answers a dub ask with the sub's own file, so the dub pin held
two copies of the sub, the payload deduped them away, and the DUB row vanished under a `DUB 1164`
badge.

## Live read, build `53fcdb3`

`one-piece-xamk74?ep=1`, three separate loads, widest provider card, chips read at 0.5/1/3/6/12 s:

| load | 0.5 s | 1 s | 3 s | 6 s | 12 s |
| --- | --- | --- | --- | --- | --- |
| 1 | SUB HD-2,HD-1,HD-3,HD-6 · DUB HD-3,HD-6 | same | same | same | same |
| 2 | same | same | same | same | same |
| 3 | same | same | same | same | same |

`another-rrbqmz?ep=2` (an episode whose pin was still thin, so the first view paid the sweep),
two further loads: SUB HD-2,HD-1,HD-4,HD-7 · DUB HD-3,HD-6 at 0.7 s, unchanged at 4 s and 10 s on
both loads. `GET /api/v1/watch/one-piece-xamk74` answered six rows on six consecutive reads.

Viewports on `one-piece-xamk74`: 1440, 768 and 390 all render the same four SUB and two DUB chips;
at 390 the row is `overflow-x: auto` with `flex-wrap: nowrap` and `scrollWidth 321 > clientWidth
250`, so it scrolls instead of wrapping.

What is still true: an episode nobody has opened before pays one sweep, and that first view can
see the sweep's rows arrive once. After it, the pin holds the whole menu and every later load
paints it whole.

## The document names each provider once (`0c08f47`)

The payload listed a provider that carries both tracks twice — `Vidstream-2, VidPlay,
Vidstream-2, VidPlay` — so a reader could not tell the dub pair from a repeat. The document now
keeps the whole dub row on the entry it belongs to (`servers[i].dub`) and the card expands it back
into the two rows it draws, so the dub keeps its own playlist, subtitles and markers.

`GET /api/v1/watch/one-piece-xamk74` after the change:

```
rows=4  dupes=0
  sub ReAnime      reanime  dub=no
  sub ReAnime 2    reanime  dub=no
  sub Vidstream-2  anikoto  dub=yes
  sub VidPlay      anikoto  dub=yes
```

`another-rrbqmz?ep=2`: `rows=5 dupes=0`, the two anikoto entries carrying their dubs. Live page,
`one-piece-xamk74?ep=1`, chips at 0.7/3/8 s: `SUB HD-2,HD-1,HD-3,HD-6 · DUB HD-3,HD-6` on every
read; badges `SUB 1180`, `DUB 1164`. At 390 the row is `321/250 auto nowrap`, so it scrolls.

Picking `DUB HD-3` plays the dub file (`fetch1.nexabloom.top/…/b23b2bb8…`), sets
`?ep=1&lang=dub&server=HD-3`, and runs the dub search —
`/api/v1/stream/resolve?anime=one-piece-xamk74&ep=1&lang=dub` followed by
`…&lang=dub&slow=1` — with the chip reading `aria-pressed="true"`.

## Stability read on `b6d6c80`

Three loads of `/watch/one-piece-xamk74?ep=1` at 1440, chips sampled at 0.5, 3 and 8 s:

```
run 1  0.5s SUB HD-2,HD-1,HD-3,HD-6 · DUB HD-3,HD-6 · 12 buttons
       3.0s same   8.0s same
run 2  0.5s same   3.0s same   8.0s same
run 3  0.5s same   3.0s same   8.0s same
```

The earlier 4/2 → 12/6 step was the second provider's tracks arriving after the first answer
was pinned; the pin now waits for both reads and the `all=1` sweep only reconciles what the
pin already wrote, so the row is whole from the first paint.
