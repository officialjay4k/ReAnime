# Top Trending — pill items

This build has no separate "Top Trending" modal: the homepage renders the
Top Trending panel (`src/lib/components/TopTrending.svelte`) directly in the
right rail. The panel shell (`hud-panel`, its corners, header, tabs and
spacing) is untouched; its anime items are now pills.

Change: each row (`a.group.relative.h-[100px]`) went from `rounded-xl` (12px)
to `rounded-full`, so the card, its banner and its hover accent are clipped to
a pill. The row box is unchanged (278×100 at 1440, 676×100 at 768), so spacing,
gaps and aspect ratio are identical.

Content inset: the big outlined rank numeral sat at `-left-3` and the pill
curve clipped its top and bottom strokes. The content row now uses
`pr-4 pl-9` (was `px-4`) so the numeral clears the curve; card size and row
spacing are unchanged.

Verified normal + Christmas at 390/768/1440. The panel is hidden below the
`lg` rail layout at 390 (it is not part of the mobile page), so there are no
mobile rows to round; hover on a row keeps the accent rail and translate.

Screenshots: `panel-normal-1440.jpg`, `panel-normal-1440-hover.jpg`,
`panel-xmas-1440.jpg`, `panel-normal-768.jpg`, `panel-xmas-768-hover.jpg`.
