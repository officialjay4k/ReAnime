# Watch page: how reanime.cz delivers the episode list

Captured 2026-12-19 from `https://reanime.cz/watch/one-piece-xamk74?ep=1180`
(Chromium, 1440×900, no login).

## What the page asks for

| Request | Purpose | Notes |
| --- | --- | --- |
| document `/watch/one-piece-xamk74?ep=1180` | 896 KB of HTML | contains the whole episode list |
| `/api/flix/21/1180?mal=21` | stream sources for the episode on screen | `21` is the MAL id |
| `/api/v1/anime/comments/one-piece-xamk74/1180?page=1&sort=new` | comments | 2.4 KB |
| `/api/v1/anime/one-piece-xamk74/recommendations` | sidebar | 1.7 KB |
| `/api/v1/anime/one-piece-xamk74/rating` | rating widget | empty body |
| `/api/thumbnails/21?mal=21` | episode stills | |
| `/api/v1/community/unread-count` | header badge | |

No request fetches the episode list. There is no `__data.json` call and no XHR for
episodes — the list is inside the document.

## The episode model, as embedded

```js
episodes:[{
  aired:"1999-10-20T00:00:00Z",
  dubbed:true,
  episodeId:"ep-1",
  episode_number:1,
  is_filler:false, is_recap:false,
  playable:true,
  subbed:true,
  title:"I'm Luffy! The Man Who's Gonna Be King of the Pirates!",
  number:1,
  titles:["…"],
  recap:false, filler:false
}, …]
```

All 1180 entries are inline. Per-episode audio availability is the `dubbed` /
`subbed` booleans on each entry — not a series counter. One Piece is
`dubbed: true` through 1164 and `dubbed: false` from 1165 on, which is what the
"DUB 1164" chip in the header reports.

## Consequences for us

- Badges must be decided from the per-episode flags in the first payload. A
  probe, a series counter, or a remembered "this title has a dub" is wrong for
  the tail of a long-running show.
- Only the sources for the episode on screen are fetched afterwards, per
  episode, from a single endpoint (`/api/flix/{mal}/{ep}`). Ours is
  `/api/v1/stream/resolve?anime=…&ep=…&lang=…`.
- Our `/api/v1/watch/{id}` already returns the full episode list; the fix was to
  carry the mirrored `subbed`/`dubbed` flags through `episodesFor()` instead of
  recomputing `number <= catalogue.dubbed` (which was 0 for One Piece), and to
  render badges from those flags only.

## Measurements after the fix (live ch.4kun.top)

| Page | Dub badges in the HTML | DUB row in the HTML |
| --- | --- | --- |
| `?ep=1` | 100 (the whole 1–100 window) | yes |
| `?ep=1180` | 64 (1101–1164) | no |

Card-level check on `?ep=1180`: 1101 and 1164 carry the badge, 1165 and 1180 do
not. Counts at first paint and after 12 s are identical, so nothing pops in.
