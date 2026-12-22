# Watch page — About Anime card

Reference: `https://reanime.cz/watch/one-piece-xamk74?ep=1` at 1440, read 2026-12-22 from the live
DOM. The reference draws two variants of this card: the one below the player from `lg` to `2xl`
(`watch-info-enter mt-8 hidden flex-col lg:flex 2xl:hidden`), and a sidebar one at `2xl` and up.

## Geometry, reference against ours (1440, both 912 wide)

| part | reference | ours before | ours now |
| --- | --- | --- | --- |
| card | 912 × 345 at (96, 909) | 912 × 345 | 912 × 345 at (96, 910) |
| poster | 142 × 214, `aspect-[2/3] lg:w-36` | same | same |
| title | `text-base lg:text-xl font-bold leading-tight line-clamp-2`, `data-anime-title` | same, plus an extra romaji line | same, romaji line gone, attribute added |
| chips | three skewed `-skew-x-12` bars, `px-2 py-0.5`, `text-[10px]` | same | same |
| description | `mt-3 line-clamp-4 lg:line-clamp-5 text-[12px] lg:text-[13px]` with AniList HTML (`<br>`, `<b>`) | plain text in a `<p>` with `whitespace-pre-line` | sanitised AniList HTML in a `<div>` |
| meta strip | `rounded border-white/5 bg-black/40 p-3`, labels `w-[60px]`, `lg:flex-row flex-wrap gap-x-8` | same | same |
| rating | 300 × 216 at (687, 930) | 300 × 216 at (687, 931) | 300 × 216 at (687, 931) |
| View Details | 295 × 40 at (689, 1193), radius 0, `bg-white/5`, `lg:w-[96%] lg:self-end` | 313 × 71, radius 5.76, `bg-black/80`, rounded box | 295 × 40 at (689, 1194), radius 0, `bg-white/5` |
| stars | `size-6`, empty `text-zinc-700`, filled amber | `size-5`, empty `text-zinc-600` | `size-6`, empty `text-zinc-700`, filled amber |
| rating caption | star glyph + average + `· N votes` | average only, no glyph | star glyph + average + votes when the server has them |

## What changed

- The description is drawn as the AniList fragment the reference draws, through `aboutHtml`, which
  keeps `br b strong i em u s p` and drops every other tag and every attribute. Anything that is not
  one of those tags becomes text, and a bare `<` is escaped rather than swallowing the rest.
- The invented romaji line under the title is gone; the reference has an empty slot there.
- `View Details` is the reference's thin skewed bar, not a rounded black box.
- The rating stars are 24 px like the reference, and the caption carries the amber star glyph.

## Data the reference shows and we do not

The reference's rating panel reads `YOUR RATING · 7/10` with `9.6 · 7720 votes` because that account
has rated the title and their database has 7720 votes on it. Our card shows `RATE THIS ANIME` and
`8.7` from AniList's average, with the votes line only when our own server has votes. Nothing is
seeded, so there is no vote count to draw.

Screenshots: `ref-about-card.png` (reference), `ours-about-card.png` (ours).

## Read on live `d83f113`

Both pages at 1440, same title:

```
REF   card 912x345 at (96,909)  btn 295x40 at (689,1193) r=0  rating 300x216 at (687,930)
      stars 5  caption "9.6 · 7722 votes"  tag "Your rating · 7/10"
      desc bold yes  data-anime-title yes  romaji line no
OURS  card 912x345 at (96,910)  btn 295x40 at (689,1194) r=0  rating 300x216 at (687,931)
      stars 5  caption "8.7"              tag "Rate this anime"
      desc bold yes  data-anime-title yes  romaji line no
```

The card is the same box in both; the caption and the tag differ because our server has no votes on
this title and this account has not rated it.

## Read on live `b6d6c80`

The rows the card shares with the reference are now the same string, and the box is the same:

```
REF   card 912x385
      Studio: Toei Animation,Funimation,Fuji TV,4Kids Entertainment,TAP,Asatsu DK,Magic Bus,
              Mushi Production,Studio Guts,Asahi Production,Avex Pictures
      Aired: 1999   Genres: Action,Adventure,Comedy,Drama,Fantasy
OURS  card 912x385   same three rows, character for character
```

The full card text diffs in two lines only — `1165` dub episodes against our `1164`, and
`9.6 · 7728 votes` against `8.7`, both from their database.

Two causes were behind the space after each comma: the each block sat on its own line, so
Svelte kept a whitespace text node between the link and the separator span, and the separator
itself was `{#if index > 0}` before every name rather than between names. Both rows are now
written on one line with the separator inside the block.
