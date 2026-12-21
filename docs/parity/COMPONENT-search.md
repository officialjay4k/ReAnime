# Search filter semantics

Measured against `https://reanime.cz/api/v1/search` on 2026-12-21, one facet at a time,
with `q=` empty so only the facet decides the answer.

## What the two sites do with several values on one facet

| request | reference | ours |
| --- | --- | --- |
| `?genre=Action` | 5773 | 5773 |
| `?genre=Action&genre=Comedy` | 5773 (first value wins) | 1552 (both required) |
| `?genre=Action,Comedy` | 1552 (both required) | 1552 |
| `?staff=John+Ledford` | 517 | 519 |
| `?staff=Justin+Cook&staff=Youta+Tsuruoka` | 355 (first value wins) | 28 (both required) |
| `?staff=Justin+Cook,Youta+Tsuruoka` | 27 | 27 |

The reference reads only the first occurrence of a repeated key, so its own answer to
the "impossible" pair is just its answer for the first name: it never said 0, it said
"Justin Cook". Its UI therefore never repeats a key; it joins the chosen names with a
comma.

We collect every occurrence (`getAll`) and every comma piece, then AND the includes and
subtract the `!` exclusions. That is why `Justin Cook` together with `Youta Tsuruoka`
answers 28 here and 355 there: those 28 titles really do credit both an English ADR
director and a Japanese animation director, so the strict answer is the correct one.

**Decision: keep the strict AND.** A filter that silently drops the second name is a
bug, not a behaviour worth copying, and the comma form — the form the reference's UI
actually sends — still answers identically on both sites (27 here, 27 there).

## Facet names

`genre`, `tag`, `staff`, `studio`, `character`, `year`, `season`, `status`, `format`,
`country`, `sort`, `page`, `limit`. A leading `!` on any value excludes it.

## Staff index

The staff/character/studio answers come from `data/people-membership.json.gz`, rebuilt by
`scripts/harvest-people-full.py`: one unsorted AniList page per title (25 staff, 25 cast,
every studio) plus each person's `name.alternative` list. See `SEARCH.md` for the
ordering and alias traps that made the first harvest match half of the reference.
