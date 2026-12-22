# Watch page — episode column, About Anime, provider row

Card `ug000016`. Measurements taken with Playwright at 1440x900 and 1920x900,
local build against the reference at the same viewport.

## Episode column reaches the comments

The reference stretches the episode column to the row height and fills it from
an absolutely positioned inner box (`lg:absolute lg:inset-x-0 lg:top-0
lg:max-h-full`), so the column ends where the comments start rather than where
the player ends.

| viewport | ours: aside height / bottom / comments top | reanime: same |
| --- | --- | --- |
| 1440 | 1175 / 1255 / 1316 | 1174 / 1254 / 1311 |
| 1920 | 839 / 919 / 980 | 881 / 961 / 1018 |

At 1920 the column is 42 px shorter than the reference because the left info
sidebar (which sets the row height at 2xl) carries less content in our data.

## About Anime

Badge row, five-line description at `lg`, Studio/Aired/Genres box, stretched
rating panel and skewed View Details button now match the reference. Text read
back from both pages at 1440 is identical apart from the rating figures:

    About Anime | ONE PIECE | 1180 | 1164 | RELEASING | Gold Roger was known ...

Screenshots: `watch-about-1440-ours.png`, `watch-about-1440-reanime.png`.

## Provider row scrolls instead of wrapping

`flex-nowrap overflow-x-auto` on the chip row, `md:max-w-full` on the card that
holds it. With twelve chips cloned into the row at runtime the row reports
`scrollWidth 892 > clientWidth 766`, the card stays 912 px wide and the document
width does not change (1430 px before and after).
