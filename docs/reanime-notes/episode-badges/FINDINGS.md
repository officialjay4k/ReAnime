# Episode card language badges — what the reference actually renders

Extracted 2026-12-16 from the live site with a signed-in member session
(`docs/reanime-notes/episode-badges/*.json|html|png` hold the raw captures).

## Evidence

| Surface                | What is drawn                                                                                                                                                                                                                                                                                                                                                                                                          | Source                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Watch page, grid view  | Numbered cell, no language chip. Cell classes: `episode-grid-stagger grid-ep-hover h-10 w-full text-[12px] font-bold tracking-widest`, `clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)`. Current episode adds `episode-playing border border-primary bg-primary text-black shadow-[0_0_15px_rgba(var(--primary-rgb),0.3)]`. Language rides on `title="Sub • Dub"`. | `list-row.html`                                     |
| Watch page, list view  | Same numbered cells (toggle only changes the container)                                                                                                                                                                                                                                                                                                                                                                | `ep-panel.html`, `grid-view.png`                    |
| Anime detail page      | No episode cards at all; only `Subbed`/`Dubbed` counters in the Stats row (`text-xs text-gray-400`)                                                                                                                                                                                                                                                                                                                    | `anime-page-labels.json`, `anime-page-episodes.png` |
| Home "Latest Episodes" | Cover cards with a rating pill (`rounded-4xl h-5 bg-black/80 border-white/10 px-1.5 text-[10px] font-medium text-white`) and a duration pill (`rounded h-5 bg-black/90 border-white/20 text-[9px]`). No SUB/DUB/FILLER chip.                                                                                                                                                                                           | `home-cards.json`, `home-card-full.html`            |
| Bundle search          | The strings `Filler`/`FILLER` appear in **none** of the 133 chunks the site ships (home, anime, watch).                                                                                                                                                                                                                                                                                                                | `.tmp/refjs/*`                                      |

## API shape (authoritative)

`GET /api/v1/anime/<slug>/episodes` → `{ "data": [ … ] }`, one row per episode:

```json
{
	"episodeId": "ep-1",
	"episode_number": 1,
	"aired": "2026-10-03T15:16:20.519Z",
	"description": "…",
	"duration": 24,
	"dubbed": true,
	"subbed": true,
	"is_filler": false,
	"is_recap": false,
	"playable": true,
	"site": "MyAnimeList",
	"thumbnail": "https://image.tmdb.org/t/p/w780/….jpg",
	"title": "The Battle Begins",
	"title_japanese": "",
	"title_romanji": "",
	"updated_at": "…",
	"url": "…"
}
```

`is_filler` / `is_recap` exist in the model but are not surfaced as badges in any
of the observed surfaces — the sample catalog (One Piece, 30 episodes) carries no
filler episode at all (`filler-sample.json`).

## Consequence for our build

The `Sub` / `Dub` / `Filler` chips we drew were an invention. Removed. Episode
links now carry `title="Sub • Dub"` (only the languages the row actually has),
matching the grid cell, and filler rows are no longer tinted amber — the
reference leaves every non-current cell neutral.

## Where badges do exist (added 2026-12-21)

| Surface                    | Badge                                                                                                                                                                                                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/schedule` timeline cards | `<span class="dub-badge c-15rkmn1">Dub</span>` next to the `time-episode` label, only when `air_type === 'dub'`. CSS: `.dub-badge.c-15rkmn1{...color:#7dd3fc;background:#38bdf81a;border:1px solid rgba(56,189,248,.4);clip-path:polygon(...)}`                        |
| Home schedule widget rows  | `<span class="rounded-md bg-sky-400/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-sky-300 uppercase">Dub</span>`, wrapper `ml-4 flex shrink-0 items-center gap-2 transition-opacity duration-300` (no opacity class — the chip is always at full strength) |

Verified live: `GET /api/v1/schedule?week=0` returns 168 rows for week 0 with
`air_type` split `raw 75 / sub 52 / dub 41`, so the chip is a per-release marker,
not a per-title dub availability flag.
