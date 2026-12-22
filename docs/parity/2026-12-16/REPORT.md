# Parity sweep

Signed in: no. Base http://127.0.0.1:12003.

- ok   390px /
- ok   390px /home
- ok   390px /search?q=naruto
- ok   390px /anime/naruto-bjfend
- ok   390px /watch/naruto-bjfend
- ok   390px /community
- ok   390px /schedule
- ok   390px /news
- ok   390px /profile/preferences
- ok   390px /shop
- ok   390px /xp
- ok   390px /messages
- ok   390px /notifications, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   390px /friends, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   390px /leaderboard
- ok   390px /watch2gether
- ok   768px /
- ok   768px /home
- ok   768px /search?q=naruto
- ok   768px /anime/naruto-bjfend
- ok   768px /watch/naruto-bjfend, 1 console error(s): Failed to load resource: the server responded with a status of 502 (Bad Gateway)
- ok   768px /community, 1 console error(s): Failed to load resource: the server responded with a status of 502 (Bad Gateway)
- ok   768px /schedule
- ok   768px /news
- ok   768px /profile/preferences
- ok   768px /shop
- ok   768px /xp
- ok   768px /messages
- ok   768px /notifications, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   768px /friends, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   768px /leaderboard
- ok   768px /watch2gether
- ok   1440px /
- ok   1440px /home
- ok   1440px /search?q=naruto
- ok   1440px /anime/naruto-bjfend
- ok   1440px /watch/naruto-bjfend, 2 console error(s): Failed to load resource: the server responded with a status of 502 (Bad Gateway)
- ok   1440px /community
- ok   1440px /schedule
- ok   1440px /news
- ok   1440px /profile/preferences
- ok   1440px /shop
- ok   1440px /xp
- ok   1440px /messages
- ok   1440px /notifications, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   1440px /friends, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   1440px /leaderboard
- ok   1440px /watch2gether
- ok   1920px /
- ok   1920px /home
- ok   1920px /search?q=naruto
- ok   1920px /anime/naruto-bjfend
- ok   1920px /watch/naruto-bjfend, 2 console error(s): Failed to load resource: the server responded with a status of 502 (Bad Gateway)
- ok   1920px /community
- ok   1920px /schedule
- ok   1920px /news
- ok   1920px /profile/preferences
- ok   1920px /shop
- ok   1920px /xp
- ok   1920px /messages
- ok   1920px /notifications, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   1920px /friends, 1 console error(s): Failed to load resource: the server responded with a status of 401 (Unauthorized)
- ok   1920px /leaderboard
- ok   1920px /watch2gether

No page overflows its viewport.

## Auth and session

The sign-in dialog is the same component in both builds, so it was compared by
markup and by behaviour rather than by eye alone.

| Check | Reference | This build |
| --- | --- | --- |
| Dialog markup at 1440 | title, two tabs, two fields, submit, footer link | identical, same class names |
| Bad credentials | no inline error, dialog stays open, challenge unresolved | identical, same state |
| `GET /api/v1/user` as guest | 401 | 401 `{success:false,user:null}` |
| Sign in | 200 + rotating token | 200, `{message,token,user_id,role,session_id}` |
| Session cookie | `project_r_token`, HttpOnly, Secure, SameSite=Lax, path `/` | same flags |
| Reload after sign in | session kept | session kept |
| Sign out | back to guest | back to guest, `/api/v1/user` 401 again |
| Failed-login rate limit | unknown (challenge blocks scripted submits) | none — recorded as a difference, backend changes are out of scope |

`auth-ref-error.png` and `auth-ours-error.png` are the same frame: filled fields,
open dialog, no error text. `auth-ours-signedin.png` is the signed-in state.

## Global chat dock

Measured on `/community` with the dock open, so the numbers are the reference's
own breakpoints rather than a guess:

| Width | Mount | Evidence |
| --- | --- | --- |
| 390 | compact strip, log top 104 | `room-*-390-ab55d17.png` |
| 768 / 1024 / 1279 | normal dock, log top 44 | breakpoint probe |
| 1280+ | side column, box `[530,842]` | side geometry probe |

The strip's children line up to the pixel at 390 — art `x14 w46`, meta `x72
w176`, time `display:none`, equaliser `x260 w18`, more `x290 w32`, play `x334
w32`, strip `380` — in both builds. Message times are the reader's own 24-hour
clock, matching the reference.

## Search filters

- Result count and paging: `21,266` unfiltered, `3,656` for Fall, `519` for
  Fall + Movie, and clearing lands on `/search?limit=36&offset=0`.
- The desktop filter row is a seven-column grid in both builds (Search, Genres,
  Year, Tags, Character, Staff, Studio) with the same computed track widths:
  `236.797px × 4 + 236.812px` at 1440 and `230.844px + 230.859px × 6` at 1920.
  The reference's Christmas banner covers the Character column in
  `search-ref-genres-open.png`, which is why it looked like six.
- A cover that 404s upstream (Tokyo Ghoul, AniList has only `medium`) now falls
  back to that rendition instead of painting an empty box, and the failure is
  handled before hydration as well.


## Page sweep, second pass

Home, schedule, news, community and watch2gether were shot at 1440 and 390 for
both builds (`sweep-*.png`). What matched and what did not:

- **Home** — hero, search field, suggestion row, both calls to action, the About
  block and its collage sit at the same coordinates. The one difference was the
  brand spelling inside the About paragraph, now fixed.
- **Schedule** — day strip, All/Sub/Dub switch, timeline rail, card geometry and
  the 12:55 PM / 1:30 PM rows are identical. Only the data behind them differs.
- **News** — card grid, badges, filters and search are in place, but the card
  body was wrong: the description slot printed the byline and the meta line was
  a bare date. Cards now show the excerpt and read "Written by <source>.
  <date>" with the source chip beside it, as the reference does. The tab set is
  derived from the live feed (Release, News, Rankings) rather than the
  reference's hand-written sections, because our articles come from a feed that
  does not carry those categories.
- **Community** — hero, composer, category counts, sort row, feed cards, the
  AnimeHub card and the Topics list line up. The support alert was missing its
  trailing "read more..." link; added. The pinned-posts carousel is absent
  because nothing is pinned yet — the reference's is populated by its own staff
  posts.
- **Watch2Gether** — hero, the six tabs and the grid match. The room grid is
  empty here because no party is open, which the empty state reports.

The Christmas nudge is the same component in both builds. Its delay is not
deterministic in the reference: it appeared on `/` in one session and not in
another, and on `/search` but not `/news`. Ours opens it once per browser after
2.5 s on any page except watch. Recorded rather than matched, since there is no
fixed behaviour to match.
