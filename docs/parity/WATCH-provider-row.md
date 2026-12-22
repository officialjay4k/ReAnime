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

## Measured

`/watch/one-piece-xamk74?ep=1` (dub badge `DUB 1164`), local build:

| viewport | SUB chips | DUB chips | resolve calls | row scroll |
| --- | --- | --- | --- | --- |
| 1440 | HD-2, HD-1, HD-3, HD-6 | HD-1, HD-3, HD-6 | `lang=sub`, `lang=dub` | fits |
| 390 | same | same | `lang=sub`, `lang=dub` | 652 / 260, scrolls to 220 |
