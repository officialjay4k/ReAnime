# Anime detail, episodes and search payloads

## The detail record

`GET /api/v1/anime/{slug}` returns a full AniList-shaped record (12 KB for a
26-episode TV series) with fourteen external ids:

```
anime_id (slug)  anilist_id  mal_id  anidb_id  animecountdown_id
animenewsnetwork_id  anime_planet_id  anisearch_id  imdb_id  kitsu_id
livechart_id  simkl_id  themoviedb_id  tvdb_id
```

Everything else follows AniList naming: `title.{english,native,romaji,user_preferred}`,
`type`, `format`, `status`, `description`, `start_date.{day,month,year}`,
`end_date`, `season`, `season_year`, `episodes_total`, `duration`,
`country_of_origin`, `is_licensed`, `source`, `hashtag`,
`trailer.{id,site,thumbnail}`, `cover_image.{color,extra_large,large,medium}`,
`banner_image`, `average_score`, `mean_score`, `mal_score`, `popularity`,
`trending`, `favourites`, `is_adult`, `is_locked`, `rating`, plus
`tags[]` (with `rank`, `category`, `is_general_spoiler`, `is_media_spoiler`),
`external_links[]`, `rankings[]`, `relations[]`, `characters[]`, `staff[]`,
`studios[]`, `artworks[]`, `next_airing_episode`, `sub_release`.

Local additions on top of AniList: `subbed` / `dubbed` (episode counts available),
`last_episode`, `last_episode_aired_at`, `last_updated`, and the viewer block:

```
can_watch  can_request  requested  watchlist  watch_progress
request_rank  request_count
```

`watchlist` is the member's folder object or `null`; `watch_progress` is the
resume point; `request_rank`/`request_count` power "you are #N in line".

`score_distribution`, `status_distribution` and `recommendation_ids` are present
but `null` — the site fetches recommendations from their own endpoint instead
(`/api/v1/anime/{slug}/recommendations`, 12 rows with `rating` and `year`).

## Episodes

`GET /api/v1/anime/{slug}/episodes`

```json
{"data":[{"episodeId":"…","episode_number":1,"title":"…","title_japanese":"…",
          "description":"…","aired":"…","duration":24,"thumbnail":"…",
          "subbed":true,"dubbed":false,"playable":true,"site":"…",
          "is_filler":false,"is_recap":false}],
 "limit":25,"offset":0,"total":25,"totalPages":1,"source":"…"}
```

`playable` is the flag the UI uses to grey out an episode that has no server, and
`site` names the provider for that episode — so availability is tracked per
episode, not per series. `is_filler` and `is_recap` come from AniList metadata and
are surfaced as badges in the list.

## Rating

`GET /api/v1/anime/{slug}/rating` → `{animeId, average, count, userScore}`.
`average` is a 0–100 AniList-style score; `userScore` is `0` when unrated.
The write side is `POST /api/v1/anime/{slug}/rating` with `{score}`.

## Search

```
GET /api/v1/search?q&page&limit&sort&facets&typeahead
GET /api/v1/search?facets=true&limit=0        facet counts only
GET /api/v1/search/facets/{facet}?q=          facet values for one field
GET /api/v1/search/trending                   8 curated rows
GET /api/v1/search/users?q&limit
```

Result row: `{anime_id, anilist_id, title{english,native,romaji}, cover_image,
format, status, genres[], season, season_year, episodes, duration, subbed,
dubbed, average_score}` with the envelope `{query, results, total, limit,
offset, processing_ms}`.

The facet payload is a straight count map per field:

```json
{"facets":{
  "format":{"TV":18400,"Movie":…,"MOVIE":…,"TV_SHORT":…,"ONA":…,"OVA":…,
            "SPECIAL":…,"Special":…,"MUSIC":…,"Music":…,"CM":…,"PV":…,
            "TV Special":…},
  "genres":{"Action":…,"Action & Adventure":…,"…":…},
  "season":{"FALL":…,"fall":…,"SPRING":…,"spring":…,"SUMMER":…,"summer":…,
            "WINTER":…,"winter":…},
  "status":{"Finished":…,"FINISHED":…,"Releasing":…,"RELEASING":…,
            "Not Yet Released":…,"NOT YET RELEASED":…,"Cancelled":…,"UNKNOWN":…}}}
```

**The casing duplicates are real.** Upstream mixes AniList enums with
title-cased display values, so `format` carries both `TV` and `TV Special`, and
`status` carries both `Finished` and `FINISHED`. Our catalogue reproduces the
title-cased keys that the UI actually renders (Finished 20200, Releasing 300,
Not Yet Released 726, Cancelled 37) and keeps the enum duplicates out of the
filter bar.

`sort` accepts `popularity`, `score`, `title`, `newest`, `episodes`. `score`
ranks by popularity upstream — verified by comparing both orderings live, which
our store already matches.

## Schedule

```
GET /api/v1/schedule?tz=UTC&week=0
```

`{schedule:[{date, day, episodes:[…anime rows…]}], timezone, week, week_start,
week_end, year}` — seven day buckets, each carrying full anime rows rather than
ids, so the grid renders without a second pass. `week` shifts the window and
`tz` decides the day boundaries (the shell requests `tz=UTC&week=0`).

## News

`GET /api/v1/news?limit&offset&category` → `{articles:[…]}`, rows carry
`published_at` as a unix number and a nested `author` object with the author's
role and frame.

## Home rows

```
GET /api/v1/top/anime?period=today|week|month&limit=10
GET /api/v1/home/latest-aired?limit
GET /api/v1/home/new-on-site?limit
GET /api/v1/home/upcoming?limit
GET /api/v1/watch/continue?limit=10
GET /api/v1/community/top-posts?limit=5
```

`/top/anime` returns `{cached, period, data[]}`; the home page asks for
`period=today&limit=10` and the sidebar marquee uses the same endpoint.
