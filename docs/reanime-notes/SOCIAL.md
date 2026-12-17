# Community, comments, notifications, friends, profiles

## Community

```
GET  /api/v1/community/posts?limit&offset&category&sort
GET  /api/v1/community/posts/{slug}
GET  /api/v1/community/posts/{slug}/comments?page&sort
POST /api/v1/community/posts
POST /api/v1/community/posts/{slug}/comments
GET  /api/v1/community/top-posts?limit=5
GET  /api/v1/community/unread-count
POST /api/v1/community/mark-all-read
```

Post row carries the author's whole social identity inline, which is how the feed
renders ranks and cosmetics without extra calls:

```json
{"id":"6b24572550c3646d6f66","title":"1k Notifications","content":"…",
 "author":"…","author_display_name":"…","author_id":"…","author_avatar":"…",
 "author_frame":"…","author_plate":"…","author_aura":9,"author_level":23,
 "author_role":"USER","category":"General","category_id":3,"flair":"…"}
```

List envelope `{hasMore, posts[]}`; `top-posts` adds `window` ("today"/"week").
`unread-count` → `{unread_count}`. Route `/community/[...slug]` covers both the
index and a thread, so a post URL is `/community/<post-slug>`.

Categories seen in the filter bar: General, Help & Support, Anime, Manga, Games,
Music, Art, Off-topic — ids are integers on the row.

## Comments

Episode, news-article and community-post comments are three separate surfaces
with the same row shape:

```
/api/v1/anime/comments/{animeId}/{ep}?page&sort
/api/v1/news/{slug}/comments?page&sort
/api/v1/community/posts/{slug}/comments?page&sort
```

Sort values seen: `new`, `top`, `old`. Pagination is page-based with
`total_comments` and `total_root_comments` in the envelope, and replies are
nested one level (`reply_count`, `replies[]`) with `parent_id` for the rest.

Likes are a tri-state, not a boolean: `likeState` is `like`, `dislike` or `none`,
and rows expose `isLiked`/`isUnliked` so the UI can show a dislike count.

## Notifications

```
GET  /api/v1/notifications/count                 {total, anime, community, friends, system}
GET  /api/v1/notifications?page                  full feed
GET  /api/v1/notifications/friends?page          friends-only feed
POST /api/v1/notifications/mark-all-read
POST /api/v1/notifications/delete                {ids}
POST /api/v1/notifications/{id}                  mark one read
GET  /api/v1/user/notification-overrides?limit    per-anime mute
```

`notification-overrides` rows: `{animeId, slug, mode, updatedAt, title, coverImage}`
with `nextCursor` paging — this is the per-series "notify me / mute" switch.

The main `/notifications` feed answered `401 Unauthorized Access` for our account
while `/notifications/friends` answered `200`. The site config explains it:

```json
{"email_verification_enabled": true,
 "require_verified_email_chat": true,
 "require_verified_email_community": true,
 "require_verified_email_episode_comments": true}
```

`emailVerified: false` on the account, so verification-gated surfaces stay closed.
Reproduce that gate: it is a real product rule, not a bug.

## Friends

```
GET  /api/v1/friends/requests            {incoming:[], outgoing:[], success}
GET  /api/v1/friends                     friend list
GET  /api/v1/friends/blocks
GET  /api/v1/friends/presence-grant      signed grant for watch_friends pushes
POST /api/v1/friends/presence-grant
```

Friend presence is pushed over the socket rather than polled, which is why the
shell asks for a grant on every page.

## Profiles

```
GET /api/v1/public/{username}            profile header + stats
GET /api/v1/public/{username}/xp         level, xp, streak
GET /api/v1/public/{username}/card       collectible card state
GET /api/v1/public/{username}/activity?limit&before
GET /api/v1/public/lists/{id}
GET  /api/v1/user                        own account
```

Public profile: `{success, user:{username,name,displayName,bio,banner,pfp,
avatarFrame,nameplate,profileEffect,profileEffectOptions,role,joinDate,
emailVerified,friendCount,isPrivate,relationship,website,anilistBanner,
stats:{totalWatching,totalCompleted,totalPlanToWatch,totalRewatching,totalRewatches}}}`.

`relationship` is `self`, `friend`, `pending`, `none` — one field drives the
friend button state (component `FriendButton`).

Activity rows: `{kind, time, link, folder, anime:{id,slug,title,titleRomaji,cover}}`
with `library: true` and `next_before` cursor.

## Leaderboard

```
GET /api/v1/leaderboard?range=week|month|all
```

Three boards in one payload: `ranking` (aura, 10 entries, each with
`{rank,userId,username,name,avatar,frame,plate,level,xp}`), `anime` (most watched,
20) and `comments` (20). `computedAt` is present but null-valued
(`0001-01-01`), so the client treats it as uncached.

## Watchlist, history, requests

```
GET  /api/v1/watchlist?limit&offset&folder&query
POST /api/v1/watchlist                    add/update {animeId, folder, notes}
GET  /api/v1/watch/continue?limit
POST /api/v1/watch/progress               {animeId, episodeId, currentTime, duration, server, language}
GET  /api/v1/requests/
POST /api/v1/requests/                    request an anime
```

Watchlist envelope: `{results:[{anime, animeId, folder, notes, createdAt,
lastUpdated, viewerFolder}], folderCounts:{All, WATCHING, COMPLETED, PLANNING,
PAUSED, DROPPED, REWATCHING}, customFolders, total, totalPages, limit, offset, query}`.

Continue-watching rows: `{anime, animeId, continueId, episodeId, currentTime,
duration, progress, server, language, lastUpdated}` — `server` is the provider id
the member last used, so the player resumes on the same source.

Requests: `{userId, animeId, status, createdAt}` rows, with `requestRank` and
`requestCount` computed per anime (the detail page shows "you are #N in line").

## Support and reporting

```
POST /api/v1/report              {target_type, target_id, reason}
GET  /api/v1/support/tickets
POST /api/v1/support/tickets
GET  /api/v1/support/tickets/{id}
POST /api/v1/contact
```

Episode reports have their own moderator queue (`/api/v1/mod/episode-reports`),
separate from comment/post reports (`/api/v1/mod/reports`).

## News

```
GET  /api/v1/news?limit&offset&category
GET  /api/v1/news/{slug}
GET  /api/v1/news/{slug}/comments?page&sort
POST /api/v1/news/create
```

Article row: `{slug, title, excerpt, category, tags[], image_url, featured,
published_at, author:{id,username,display_name,pfp,role,avatar_frame}}`.
`/news/create` is member-authored news behind a role gate.
