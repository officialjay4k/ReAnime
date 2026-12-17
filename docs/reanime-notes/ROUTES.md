# Route map

Extracted from the client route dictionary in `entry_app` (the SvelteKit `dictionary`
object) and then verified by loading every route logged in and recording the requests
it made. The dictionary is the authoritative list: it is what the router matches.

## The dictionary

```
"/"
"/@[username]"
"/@[username]/activity"
"/anime/[slug]"
"/chess"
"/chess/games"
"/chess/review"
"/chess/[id]"
"/community"
"/community/[...slug]"
"/continue-watching"
"/friends"
"/guidelines"
"/guides"
"/guides/basics-of-using-any-piracy-site"
"/guides/level-system"
"/guides/selenite"
"/guides/subtitles"
"/guides/watch2gether-voice"
"/home2"
"/home"
"/leaderboard"
"/lists"
"/list/[id]"
"/news"
"/news/create"
"/news/[slug]"
"/notifications"
"/patterns"
"/privacy"
"/profile/[[section]]"
"/random"
"/requests"
"/sample-player"
"/schedule"
"/search"
"/shop"
"/support"
"/support/[id]"
"/terms"
"/toast-probe"
"/watch2gether"
"/watch2gether/[slug]"
"/watchlist"
"/watch/[slug]"
"/xp"
```

44 routes. `/sample-player`, `/patterns` and `/toast-probe` are internal harness
pages that ship in production; `/home2` is an alternate home layout.

## Every page shares a shell

Seven calls fire on every authenticated page, before any page data:

```
GET /api/v1/notifications/count
GET /api/v1/friends/requests
GET /api/v1/community/unread-count
GET /api/v1/user/settings
GET /api/v1/friends/presence-grant
GET /api/v1/user/level-ups
GET /api/v1/user/ws-ticket
```

`/watch2gether/[slug]` and `/sample-player` drop `community/unread-count`; the
landing page `/` only makes the last four. Everything below is what each page adds
on top of the shell.

## Page-specific calls

### `/`  [200]
```
(shell only)
```

### `/home`  [200]
```
/top/anime?period=today&limit=10
/schedule?tz=UTC&week=0
/community/top-posts?limit=5
/watch/continue?limit=10
```

### `/home2`  [200]
```
/top/anime?period=today&limit=10
/schedule?tz=UTC&week=0
/watch/continue?limit=10
```

### `/random`  [200]
```
/discover/random
/anime/the-aristocrat-s-otherworldly-adventure-serving-gods-who-go-too-far-6trvh8/__data.json?x-appkit-invalidated=001
/user
```

### `/profile`  [200]
```
/site/config
/user/notification-overrides?limit=1
/user/anilist/info
/user/mal/info
```

### `/requests`  [200]
```
/requests/
```

### `/guidelines`  [200]
```
/guidelines
```

### `/chess`  [200]
```
/chess/tables
/chess/queue
```

### `/chess/games`  [200]
```
/chess/games
```

### `/anime/the-exiled-heavy-knight-knows-how-to-game-the-system-fx3zx4`  [200]
```
/user
```

### `/watch/the-exiled-heavy-knight-knows-how-to-game-the-system-fx3zx4`  [200]
```
/anime/the-exiled-heavy-knight-knows-how-to-game-the-system-fx3zx4/rating
/anime/comments/the-exiled-heavy-knight-knows-how-to-game-the-system-fx3zx4/1?page=1&sort=new
/api/thumbnails/180136?mal=59741
/api/flix/180136/1?mal=59741
/anime/the-exiled-heavy-knight-knows-how-to-game-the-system-fx3zx4/recommendations
/user/ws-ticket?scope=watch
```

### `/@itzjay4kTV`  [200]
```
/public/itzjay4kTV/xp
/public/itzjay4kTV/card
```

### `/@itzjay4kTV/activity`  [200]
```
/public/itzjay4kTV/activity?limit=5
```

### `/news/the-apothecary-diaries-movie-final-trailer-9e9f7e`  [200]
```
/news/the-apothecary-diaries-movie-final-trailer-9e9f7e/comments?page=1&sort=new
```

### `/community/1k-notifications-ef1dc9`  [200]
```
/community/posts/1k-notifications-ef1dc9/comments?page=1&sort=new
```

### `/watch2gether/the-ramparts-of-ice-season-2-sml8skdp9i`  [200]
```
/watch2gether/the-ramparts-of-ice-season-2-sml8skdp9i/host-grant
```

