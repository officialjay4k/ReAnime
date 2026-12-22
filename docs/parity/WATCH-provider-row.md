# Watch page — provider row: dub badge, horizontal scroll, stable list

Card `ug000021`. Three complaints, each measured on a local build against the
reference and then on `ch.4kun.top`.

## The list no longer flickers

`resolveLang` used to publish its answer by replacing the entry for the track,
so a later sweep that came back shorter than the one before it dropped buttons
the viewer had already seen: eight, then none, then three, then none. The same
write published `[]` on a failed attempt, which emptied the row outright.

Answers now go through `publishRows` (`src/lib/provider-list.ts`), which merges
into the existing entry and returns the previous list untouched when the answer
is empty or adds nothing. The row itself renders from `providerOptions`, whose
baseline is the slot ladder, so the buttons are there from the first paint and a
sweep can only fill slots in.

Measured on a 18-second sample, one reading every 150 ms: SUB 8 → 8, DUB 8 → 8,
no reading below eight, no reading at zero. A retry no longer clears the row
before re-resolving, and a failed refresh leaves the buttons in place.

## A dub badge always keeps its promise

Three separate signals can claim a dub: the episode's own flag, the number of
flagged episodes, and the series count the badge is printed from. Only the first
two were consulted, so a badge could sit above a row that read "No source", and
a dub sweep was skipped unless the episode's own flag was set.

`dubIsAvailable` accepts any of the three, and the background sweep now runs for
the dub whenever the badge claims one. `dubEmpty` requires an actual answer and
never fires while the episode carries a dub badge.

With every dub resolve forced to answer `{"servers": []}` the DUB row still
shows its eight buttons, the page never prints "No source" or "no dub", and five
dub resolves were still attempted — it keeps looking.

## The row scrolls sideways

The chips had no `shrink-0`, so a full row squeezed them instead of overflowing,
and the card holding the row was sized to its content, so extra chips widened
the card and the page.

Chips now keep their width (`shrink-0`, `whitespace-nowrap`) and the row is
`overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-smooth`.

| viewport | chips | scrollWidth / clientWidth | scrollLeft reaches | document width |
| --- | --- | --- | --- | --- |
| 390 | 8 | 652 / 260 | 240 | 390 (unchanged) |
| 1440 | 8 | 652 / 652 (fits) | – | 1430 (unchanged) |
| 1440 | 14 (cloned) | 1145 / 766 | 300 | 1430 (unchanged) |
