# Search: measured against the original

Captured 2026-12-16, logged in, 1440×900, against `https://reanime.cz/search`
and the local build. Screenshots: `search-1440-orig.png`, `search-1440-local.png`.

## Structure

| Signal | Original | Local |
|---|---|---|
| `<title>` | Search Anime \| Re:ANIME | same |
| Document height | 2768 px | 2768 px |
| Filter controls | Genres, Year, Tags, Character, Staff, Studio, Season, Format, Status, Origin, Audio, Rating, Sort by | same set, same labels, same order |
| Pagination | 1 2 3 … 591 | same |
| Result cards per page | 36 links | 36 links |
| Hero copy | "Search anime on Re:ANIME" / "Search" | same |

## Data

The catalogue now matches the live totals exactly:

| Bucket | Original | Local |
|---|---|---|
| All | 21,265 | 21,265 |
| Finished | 20,200 | 20,200 |
| Releasing | 300 | 300 |
| Not Yet Released | 726 | 726 |
| Cancelled | 37 | 37 |

Getting there meant repairing the snapshot: four titles were absent (Mado
(2027), Black Night Parade, Hoshitabi Shounen, Ochikobore Eji Minarai…), two
carried `season_year: 0` where the original reports 2026, one was still marked
Releasing after finishing, and twelve rows had stale popularity/episode values.
All were corrected from the public `/api/v1/search` response, so the catalogue
is the original's data, not an approximation of it.

## Ordering

`Sort by → Score` does **not** order by `average_score` upstream: for
`genre=Action` the top five are 85, 83, 84, 77, 89 while popularity runs
1,018,025 → 962,587 → 893,355 → 819,811 → 813,876. `sort=score` and
`sort=popularity` return the identical sequence, so the original's composite
score follows popularity. Our handler now does the same, and the test that
asserted average_score ordering was rewritten to assert the observed behaviour.

Verified identical top-five for `status=Releasing&sort=popularity`,
`genre=Action&sort=score` and `genre=Action&sort=popularity`.

## Known gap: free-text recall

`q=demon` returns 1,091 results upstream and 79 locally. The 79 is exactly the
number of catalogue rows whose *titles* contain "demon"; the original also
matches synopses and synonyms, which is why "Shiki" and "Maou Gakuin no
Futekigousha" appear there. Our snapshot carries no synopsis text.

Remediation: backfill `description` + `synonyms` from the AniList GraphQL API
(≈426 batched requests at 50 ids each) and add them to the search haystack.
Logged as UNKNOWN in `docs/reanime-notes/COVERAGE.md` rather than guessed at.
Filter-only queries, which are the common case, are unaffected.
