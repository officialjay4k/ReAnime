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
