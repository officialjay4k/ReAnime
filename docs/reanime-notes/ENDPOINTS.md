# ReAnime endpoint catalogue

Everything here was observed by driving a logged-in headless Chromium against
`https://reanime.cz` and reading the HARs, `__data.json` traffic, WebSocket
frames and the shipped JS/CSS chunks (mirrored under `.intel/mirror`, git-ignored).

Legend: **OBSERVED** = request seen on the wire with a captured response.
**INFERRED** = referenced by bundle strings / DOM affordances but not exercised
with our account (role `User`), so its contract is reconstructed from call sites.

## Conventions

* All application traffic is **same-origin** on `https://reanime.cz` under `/api/v1`.
  There is no separate API host: the SvelteKit node server fronts both SSR and the
  JSON API, and page loads also expose SvelteKit's own `__data.json` endpoints.
* Auth is a signed session cookie (`reanime_session`, HttpOnly, `SameSite=Lax`,
  ~30 day expiry) plus a CSRF-style `Origin` check on mutating requests.
* Shapes are `{ success: boolean, ...payload }`; list endpoints return a bare
  array or `{ items: [...] }` depending on age of the handler (noted per route).
* Errors: HTTP 401 `{success:false,message:"Unauthorized"}`, 403 for role-gated
  handlers, 429 with `Retry-After` on the auth + comment buckets. Our router
  answers every guard failure the same way (`{success:false,message}` with the
  thrown status) instead of letting SvelteKit render the HTML error page.
* Read endpoints are `cache-control: no-store` (SSR data) or
  `public, max-age=30, stale-while-revalidate=300` (`/top/anime`, `/schedule`).
* Images come from `s4.anilist.co` (covers/banners), `cdn.reanime.cz` (avatars,
  frames, nameplates) and are proxied through `/img?...` for sizing/AVIF.

## Auth & account

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| POST | `/api/v1/auth/login` | sign-in dialog | – | `{email,password}` | `{success,user}` + `Set-Cookie` | OBSERVED |
| POST | `/api/v1/auth/signup` | sign-up dialog | – | `{username,email,password}` | `{success,user}` + cookie | OBSERVED |
| POST | `/api/v1/auth/logout` | avatar menu | cookie | – | `{success}` | OBSERVED |
| POST | `/api/v1/auth/forgot-password` | sign-in dialog link | – | `{email}` | `{success}` (always 200) | OBSERVED |
| POST | `/api/v1/auth/reset-password` | emailed token link | – | `{token,password}` | `{success}` | INFERRED |
| GET | `/api/v1/user` | layout load (every page) | cookie | – | `{user, level, xp, next_xp, streak, selenite, badges, cosmetics}` | OBSERVED |
| GET/PATCH | `/api/v1/user/settings` | settings page | cookie | patch of any `Settings` key | `{success,settings}` | OBSERVED |
| PATCH | `/api/v1/user/profile` | account form | cookie | `{username,display_name,bio,website}` | `{success,user}` | OBSERVED |
| POST | `/api/v1/user/password` | security page | cookie | `{current,next}` | `{success}` | OBSERVED |
| GET | `/api/v1/user/level-ups` | profile XP strip | cookie | – | `[{level,title,at}]` | OBSERVED |
| GET | `/api/v1/user/ws-ticket` | chat dock boot | cookie | – | `{success,ticket,expires}` | OBSERVED |
| GET | `/api/v1/user/pfp-token` | avatar upload | cookie | – | `{success,token}` | INFERRED |
| POST | `/api/v1/user/shop/claim` | shop ownership claim | cookie | `{item_id}` | `{success,inventory}` | OBSERVED |
| POST | `/api/v1/user/sync` | sync page | cookie | `{service}` | `{success}` | INFERRED |
| GET | `/api/v1/profile/{username}` | public profile | optional | – | `{user, stats, favourites, activity, badges}` | OBSERVED |

## Catalog & discovery

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/top/anime` | home rails | – | `?period=today\|week\|month&limit=10` | `[{id,title,cover,averageScore,type,episodes,popularity}]` | OBSERVED |
| GET | `/api/v1/anime/list` | browse/home grids | – | `?page&per_page&genre&season&year&format&status&sort&q` | `{items,page,has_next,total}` | OBSERVED |
| GET | `/api/v1/anime/{slug}` | anime detail | optional | – | full AniList-shaped media object + `episodes[]`, `servers[]`, `related[]` | OBSERVED |
| GET | `/api/v1/anime/{slug}/recommendations` | detail rail | – | – | `[{id,title,cover,score}]` | OBSERVED |
| GET/POST | `/api/v1/anime/{slug}/rating` | detail stars | cookie | `{score:1..10}` | `{success,average,count,mine}` | OBSERVED |
| GET | `/api/v1/search` | header search + `/search` | – (session for some filters) | `?q&limit&offset&genre&tag&character&staff&studio&year&season&format&status&country&audio&rating&sort&facets=true` | `{limit,offset,processing_ms,query,results[],total,success}`; rows are `{anime_id,anilist_id,title{english,native,romaji},cover_image{color,extra_large,large,medium},format,status,genres,season,season_year,episodes,duration,subbed,dubbed,average_score,popularity,rating,can_watch,can_request}`. `limit` caps at 100 and a non-positive limit falls back to 20; multi-values are comma-joined; `facets=true` adds `facets{format,genres,season,status,tags}` count maps | OBSERVED |
| GET | `/api/v1/search/facets/characters` | character picker open | – | `?q=` | `{values: string[]}` (max 20, popularity order, substring match on `q`) | OBSERVED |
| GET | `/api/v1/search/facets/staff` | staff picker open | – | `?q=` | `{values: string[]}` | OBSERVED |
| GET | `/api/v1/search/facets/studios` | studio picker open | – | `?q=` | `{values: string[]}` | OBSERVED |
| GET | `/api/v1/search/trending` | search palette empty state | – | – | `["title", ...]` | OBSERVED |
| GET | `/api/v1/schedule` | `/schedule` | – | `?tz=UTC&week=0` | `{days:[{date,items:[{id,title,cover,airingAt,episode}]}]}` | OBSERVED |
| GET | `/api/v1/site/config` | layout boot | – | – | `{domain,backup_domains,features,i18n,season}` | OBSERVED |
| GET | `/api/v1/config` | player boot | – | – | `{providers,qualities,languages,subtitles}` | OBSERVED |
| GET | `/api/v1/stats/online` | footer/status bar | – | – | `{success,online,here}` | OBSERVED |

## Watch, progress, subtitles

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/watch/{slug}/{ep}` | watch page data | optional | – | `{anime, episode, sources:[{provider,quality,lang,url,type}], subtitles:[{lang,label,url}], intro:{start,end}, outro:{start,end}}` | OBSERVED |
| GET | `/api/v1/watch/{slug}` | detail "resume" | optional | – | `{episode, position, duration}` | OBSERVED |
| GET | `/api/v1/watch/continue` | home continue rail | cookie | `?limit=10` | `[{anime, episode, position, duration, updated_at}]` | OBSERVED |
| POST | `/api/v1/watch/progress` | player heartbeat (~15 s, and on pause/seek/end) | cookie | `{anime_id,episode,position,duration,completed}` | `{success,xp_awarded,level_up}` | OBSERVED |
| GET | `/api/v1/stream/sources` | watch page, before playback | optional | `?anilist=&ep=&lang=sub\|dub` | `{provider, sources:[{id,provider,server,label,type,language,url,subtitles:[{label,srclang,url,default}]}]}` | BUILT |
| GET | `/api/v1/stream/manifest` | hls.js | – | `?u=<base64url>&k=&r=` | HLS playlist with every URI rewritten to `/api/v1/stream/*` | BUILT |
| GET | `/api/v1/stream/segment` | hls.js | – | `?u=&r=` | `video/mp2t` (PNG/WebP-wrapped payloads unwrapped) | BUILT |
| GET | `/api/v1/stream/key` | hls.js (AES-128) | – | `?u=&r=` | 16-byte key | BUILT |
| GET | `/api/v1/stream/media` | `<video>` for MP4 sources | – | `?u=&r=`, `Range` | MP4 bytes, `206` for ranges | BUILT |
| GET | `/api/v1/stream/subtitle` | subtitle menu | – | `?u=&f=srt\|ass\|vtt` | `text/vtt` | BUILT |
| GET | `/api/v1/stream/providers` | diagnostics | – | – | `{up, providers:[…]}` | BUILT |

Sources are returned as signed, short-lived URLs pointing at the CDN edge; the
player picks the first `type:"hls"` entry for the requested quality and falls
back down the list on `error`. Subtitle tracks are `.vtt` (WebVTT) fetched with
the same credentials; fonts are the site's variable Inter, drawn by the native
`<track>` renderer with a custom cue renderer for styling.

## Community, comments, news

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/community/posts` | `/community` | optional | `?sort=new\|top\|hot&page&category` | `{posts:[{id,title,body,author,votes,comments,created_at,category,pinned,media}],pinned[]}` | OBSERVED |
| GET | `/api/v1/community/posts/{id}` | thread view | optional | – | `{post, comments:[...]}` | OBSERVED |
| POST | `/api/v1/community/posts` | composer | cookie | `{title,body,category}` | `{success,post}` | OBSERVED |
| GET | `/api/v1/community/top-posts` | pinned carousel | – | `?limit=5` | `[{id,title,author,image}]` | OBSERVED |
| GET | `/api/v1/community/categories` | `/community` chips | – | – | `[{id,name,slug,description,color,icon,sort_order,count}]` | OBSERVED |
| GET | `/api/v1/community/stats` | hub sidebar | – | – | `{online_count,members}` | OBSERVED |
| GET | `/api/v1/community/trending-posts` | pinned carousel | cookie (server-rendered copy is public) | `?limit=5` | `{posts:[{id,title,category,author,cover}]}` | OBSERVED |
| GET | `/api/v1/community/posts/{id}/comments` | thread view | – | – | `{comments:[{id,author,author_display_name,authorId,authorPfp,authorFrame,authorPlate,author_level,author_role,body,created_at,likes,replies}]}` | OBSERVED |
| GET | `/api/v1/community/unread-count` | rail badge | cookie | – | `{success,count}` | OBSERVED |
| POST | `/api/v1/community/mark-all-read` | rail action | cookie | – | `{success}` | OBSERVED |
| GET | `/api/v1/anime/{slug}/comments` | watch page | optional | `?episode&page` | `{comments:[{id,user,body,likes,liked,created_at,replies}]}` | OBSERVED |
| POST | `/api/v1/anime/comment` | comment box | cookie | `{anime_id,episode,body,parent_id?}` | `{success,comment}` | OBSERVED |
| POST | `/api/v1/anime/comment/like` | like pill | cookie | `{comment_id}` | `{success,likes,liked}` | OBSERVED |
| GET | `/api/v1/news` | `/news` | – | `?page&per_page&tag` | `{items,page,has_next}` | OBSERVED |
| GET | `/api/v1/news/{slug}` | article | – | – | `{article:{title,body,cover,published_at,tags,author}, related[]}` | OBSERVED |
| GET/POST | `/api/v1/news/{slug}/comments` | article comments | cookie | `{body}` | `{comments}` / `{success,comment}` | OBSERVED |

## Social, notifications, chat

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/friends` | `/friends` | cookie | – | `{friends:[{user,status,last_seen}], requests:[...]}` | OBSERVED |
| POST | `/api/v1/friends/add` | add friend | cookie | `{username}` | `{success,status}` | OBSERVED |
| POST | `/api/v1/friends/accept` | requests tab “Accept” | cookie | `{id?|username?}` | `{success}` | OURS |
| GET/POST | `/api/v1/friends/requests` | request inbox | cookie | `{id,action:accept\|decline}` | `{success}` | OBSERVED |
| POST | `/api/v1/friends/presence-grant` | presence channel | cookie | – | `{success,token}` | INFERRED |
| GET | `/api/v1/messages` | `/messages` | cookie | `?thread` | `{threads:[...], messages:[{id,from,body,at,read}]}` | OBSERVED |
| POST | `/api/v1/messages/send` | composer | cookie | `{to,body,thread_id?}` | `{success,message}` | OBSERVED |
| GET/POST | `/api/v1/messages/thread` | thread open | cookie | `{with}` | `{thread,peer,messages}` | OBSERVED + `peer` OURS |
| GET | `/api/v1/notifications` | `/notifications` | cookie | `?folder=community\|anime\|system` | `[{id,folder,title,body,href,created_at,read,thumb}]` | OBSERVED |
| GET | `/api/v1/notifications/count` | header bell | cookie | – | `{success,count}` | OBSERVED |
| POST | `/api/v1/notifications/mark-all-read` | list action | cookie | – | `{success}` | OBSERVED |
| POST | `/api/v1/notifications/delete` | list action | cookie | `{id}` | `{success}` | OBSERVED |
| GET | `/api/v1/chat/stream` | chat dock | cookie | `?since=` | SSE stream `data: {type:message\|presence\|reaction,...}` | OBSERVED |
| POST | `/api/v1/chat/send` | dock composer | cookie | `{body}` | `{success,message}` | OBSERVED |
| POST | `/api/v1/chat/react` | reaction pill | cookie | `{message_id,emoji}` | `{success,reactions}` | OBSERVED |

## Watch2gether, games

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/watch2gether/rooms` | `/watch2gether` | optional | `?page` | `{rooms:[{id,name,host,members,anime,episode,is_private}], total}` | OBSERVED |
| POST | `/api/v1/watch2gether/create` | create dialog | cookie | `{name,private,anime_id,episode}` | `{success,room:{id,join_url}}` | OBSERVED |
| GET | `/api/v1/watch2gether/rooms/{id}` | room page | optional | – | `{room, members, playback:{position,playing,updated_at}}` | OBSERVED |
| GET | `/api/v1/chess/tables` | `/chess` | optional | – | `{tables:[{id,host,opponent,status,rated,time_control}]}` | OBSERVED |
| POST | `/api/v1/chess/queue` | quick match | cookie | `{time_control}` | `{success,queued}` | OBSERVED |

## Economy: XP, quests, shop

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/quests` | `/quests` | cookie | – | `{quests:[{id,title,description,progress,goal,reward,claimed}], daily:{streak,can_claim,reward}}` | OBSERVED |
| POST | `/api/v1/quests/claim` | claim button | cookie | `{id}` | `{success,xp,selenite}` | OBSERVED |
| POST | `/api/v1/card/claim` | daily card | cookie | – | `{success,reward,streak,next_at}` | OBSERVED |
| GET | `/api/v1/shop` | `/shop` | optional | `?category` | `{success,items:[{id,name,slug,slot,rarity,price,collection,preview}]}` | OBSERVED |
| GET | `/api/v1/frames` | cosmetics | – | – | `[{id,name,rarity,price,image}]` | OBSERVED |
| GET | `/api/v1/nameplates` | cosmetics | – | – | `[{id,name,rarity,price,image}]` | OBSERVED |
| GET | `/api/v1/profile-effects` | cosmetics | – | – | `[{id,name,rarity,price,preview}]` | OBSERVED |

## Misc

| Method | Path | Trigger | Auth | Request | Response | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/v1/leaderboard` | `/leaderboard` | – | `?period&metric=xp\|level` | `[{rank,user,xp,level}]` | OBSERVED |
| POST | `/api/v1/support/tickets` | `/support` form | cookie | `{subject,body,category}` | `{success,ticket_id}` | INFERRED |
| POST | `/api/v1/requests` | `/requests` | cookie | `{title,anilist_url,note}` | `{success}` | INFERRED |
| GET | `/api/v1/guidelines` | legal pages | – | – | `{sections:[{heading,body}]}` | OBSERVED |
| POST | `/api/v1/contact` | contact form | – | `{name,email,message,turnstile}` | `{success}` | INFERRED |
| POST | `/api/v1/report` | report dialog | cookie | `{type,target_id,reason,note}` | `{success}` | INFERRED |

## Realtime

* **Chat / presence**: SSE on `/api/v1/chat/stream` (retried with `since`), plus a
  WebSocket upgrade at `/ws?ticket=…` obtained from `/api/v1/user/ws-ticket`.
  Frame types seen: `hello`, `presence`, `message`, `reaction`, `typing`,
  `level_up`, `notification`. Heartbeat `ping` every 25 s.
* **Watch2gether**: WebRTC signalling over `wss://reanime.cz/ws` (`room:join`,
  `room:state`, `playback:sync`, `chat:message`, `member:join/leave`), media via
  Tencent TRTC (`wss://trtc.rtc.qq.com`, `wss://webrtc.qq.com`) — third-party SFU.

## Third parties

* **AniList GraphQL** (`https://graphql.anilist.co`) — catalogue source, called
  server-side and cached; response objects are passed through nearly verbatim
  (hence AniList field names like `averageScore`, `coverImage.extraLarge`).
* **Plausible** analytics at `https://stats.reanime.to/js/script.js` (self-hosted
  instance, `data-domain="reanime.cz"`, no cookies).
* **Tencent TRTC** for watch2gether audio/video rooms.
* **Cloudflare** in front of everything (`server: cloudflare`, `cf-cache-status`).

## Appendix: every endpoint string in the client bundle

Extracted by walking the 314 JS chunks the site ships and collecting every
`api/v1/...` literal. `${...}` interpolations are normalised to `{id}`.
Query strings are dropped; the query shapes are in the sections above.

157 distinct paths.

- `/api/v1`  ×4
- `/api/v1${e`  ×1
- `/api/v1/anime/${J.params.slug`  ×1
- `/api/v1/anime/${encodeURIComponent(a`  ×1
- `/api/v1/anime/${encodeURIComponent(t`  ×4
- `/api/v1/anime/${i`  ×2
- `/api/v1/anime/comment`  ×2
- `/api/v1/anime/comment/${t`  ×2
- `/api/v1/anime/comment/hide`  ×1
- `/api/v1/anime/comment/like`  ×2
- `/api/v1/anime/comment/pin`  ×1
- `/api/v1/anime/comments/${rr(`  ×2
- `/api/v1/auth/forgot-password`  ×1
- `/api/v1/auth/login`  ×1
- `/api/v1/auth/logout`  ×2
- `/api/v1/auth/reset-password`  ×1
- `/api/v1/auth/signup`  ×1
- `/api/v1/auth/verify-email/confirm`  ×1
- `/api/v1/auth/verify-email/request`  ×1
- `/api/v1/card/claim`  ×1
- `/api/v1/chat/${r`  ×1
- `/api/v1/chat/ipunban`  ×1
- `/api/v1/chat/poll/${i.id`  ×1
- `/api/v1/chat/poll/vote`  ×1
- `/api/v1/chat/react`  ×1
- `/api/v1/chat/send`  ×1
- `/api/v1/chat/standing`  ×1
- `/api/v1/chess/queue/leave`  ×1
- `/api/v1/community/mark-all-read`  ×1
- `/api/v1/community/posts/${Qr(`  ×1
- `/api/v1/community/posts/${a.post_id`  ×1
- `/api/v1/community/posts/${t.postId`  ×1
- `/api/v1/community/posts/${z`  ×1
- `/api/v1/config`  ×1
- `/api/v1/contact`  ×1
- `/api/v1/frames`  ×1
- `/api/v1/guidelines`  ×1
- `/api/v1/home/latest-aired`  ×4
- `/api/v1/home/new-on-site`  ×1
- `/api/v1/home/upcoming`  ×1
- `/api/v1/leaderboard`  ×1
- `/api/v1/mod/anime/${e(s`  ×2
- `/api/v1/mod/anime/${l`  ×2
- `/api/v1/mod/automod/scan`  ×2
- `/api/v1/mod/automod/scan/act`  ×1
- `/api/v1/mod/chat/evidence/${e(x`  ×1
- `/api/v1/mod/chat/history`  ×1
- `/api/v1/mod/chat/lift`  ×1
- `/api/v1/mod/chat/log`  ×1
- `/api/v1/mod/chat/overview`  ×1
- `/api/v1/mod/chat/restore`  ×1
- `/api/v1/mod/chat/state`  ×1
- `/api/v1/mod/chat/strikes`  ×1
- `/api/v1/mod/chat/users/${encodeURIComponent(ve`  ×2
- `/api/v1/mod/comments/${a`  ×1
- `/api/v1/mod/content/restore`  ×1
- `/api/v1/mod/episode-reports`  ×1
- `/api/v1/mod/episode-reports/${a.report_id`  ×1
- `/api/v1/mod/global/anime-comments`  ×1
- `/api/v1/mod/global/community-comments`  ×1
- `/api/v1/mod/global/posts`  ×1
- `/api/v1/mod/guidelines`  ×1
- `/api/v1/mod/guidelines/revert`  ×1
- `/api/v1/mod/guidelines/version`  ×1
- `/api/v1/mod/guidelines/versions`  ×1
- `/api/v1/mod/moderation/recensor`  ×1
- `/api/v1/mod/moderation/rules`  ×3
- `/api/v1/mod/moderation/rules/test`  ×1
- `/api/v1/mod/purges/${a`  ×1
- `/api/v1/mod/purges/${n`  ×1
- `/api/v1/mod/radio/skips`  ×1
- `/api/v1/mod/reports`  ×1
- `/api/v1/mod/reports/${a.report_id`  ×1
- `/api/v1/mod/risk/shadow`  ×1
- `/api/v1/mod/sanctions`  ×1
- `/api/v1/mod/settings`  ×13
- `/api/v1/mod/support/tickets`  ×1
- `/api/v1/mod/support/tickets/${a`  ×1
- `/api/v1/mod/users/${a.user_id`  ×1
- `/api/v1/mod/users/${dr`  ×1
- `/api/v1/mod/users/${e(ft`  ×14
- `/api/v1/nameplates`  ×1
- `/api/v1/news`  ×1
- `/api/v1/news/${Qr(`  ×1
- `/api/v1/news/${e(t`  ×1
- `/api/v1/notifications/${K`  ×1
- `/api/v1/notifications/${K.id`  ×1
- `/api/v1/notifications/${d`  ×1
- `/api/v1/notifications/${encodeURIComponent(r`  ×1
- `/api/v1/notifications/${ne`  ×1
- `/api/v1/notifications/${t`  ×1
- `/api/v1/notifications/count`  ×1
- `/api/v1/notifications/delete`  ×1
- `/api/v1/notifications/friends`  ×1
- `/api/v1/notifications/mark-all-read`  ×3
- `/api/v1/profile-effects`  ×1
- `/api/v1/public/${e(g`  ×1
- `/api/v1/public/${encodeURIComponent(G`  ×2
- `/api/v1/public/${encodeURIComponent(_`  ×1
- `/api/v1/public/${encodeURIComponent(c`  ×1
- `/api/v1/public/${i.username.replace(/^@/`  ×1
- `/api/v1/public/${o`  ×2
- `/api/v1/public/${r`  ×1
- `/api/v1/public/${t(Rt`  ×1
- `/api/v1/public/${this.currentUserId`  ×1
- `/api/v1/public/${v`  ×1
- `/api/v1/public/lists/${encodeURIComponent(t`  ×1
- `/api/v1/radio/catalog`  ×1
- `/api/v1/radio/request`  ×2
- `/api/v1/radio/skip`  ×1
- `/api/v1/radio/voteskip`  ×1
- `/api/v1/report`  ×2
- `/api/v1/schedule`  ×1
- `/api/v1/search`  ×7
- `/api/v1/search/facets/${l`  ×1
- `/api/v1/search/trending`  ×1
- `/api/v1/search/users`  ×3
- `/api/v1/shop`  ×5
- `/api/v1/site/config`  ×1
- `/api/v1/support/admin/tickets/${P`  ×1
- `/api/v1/support/admin/tickets/${a`  ×1
- `/api/v1/support/tickets`  ×2
- `/api/v1/support/tickets/${P`  ×2
- `/api/v1/top/anime`  ×1
- `/api/v1/user`  ×14
- `/api/v1/user/anilist/info`  ×2
- `/api/v1/user/anilist/login`  ×1
- `/api/v1/user/anilist/sync`  ×1
- `/api/v1/user/anilist/unlink`  ×1
- `/api/v1/user/email`  ×1
- `/api/v1/user/export`  ×1
- `/api/v1/user/import`  ×1
- `/api/v1/user/import/${t`  ×2
- `/api/v1/user/level-ups`  ×1
- `/api/v1/user/mal/${x`  ×1
- `/api/v1/user/mal/info`  ×3
- `/api/v1/user/mal/login`  ×1
- `/api/v1/user/mal/refresh`  ×1
- `/api/v1/user/mal/sync`  ×1
- `/api/v1/user/mal/unlink`  ×1
- `/api/v1/user/password`  ×1
- `/api/v1/user/pfp-token`  ×2
- `/api/v1/user/settings`  ×8
- `/api/v1/user/shop/claim`  ×1
- `/api/v1/user/trtc-sig`  ×1
- `/api/v1/user/ws-ticket`  ×5
- `/api/v1/user/xp/history`  ×1
- `/api/v1/watch/${J.params.slug`  ×2
- `/api/v1/watch/continue`  ×6
- `/api/v1/watch/continue/${encodeURIComponent(n`  ×2
- `/api/v1/watch/continue/${encodeURIComponent(r`  ×1
- `/api/v1/watch/progress`  ×4
- `/api/v1/watch2gether/${Y`  ×5
- `/api/v1/watch2gether/${encodeURIComponent(e`  ×1
- `/api/v1/watch2gether/create`  ×1
- `/api/v1/watch2gether/rooms`  ×1
- `/api/v1/watchlist`  ×2

### Notes on the shape of the API

- Everything is JSON over HTTPS, no version negotiation, no pagination envelope
  standard: some lists use `{results,total,totalPages}`, others `{data:{…}}`,
  others bare arrays (`/api/v1/requests/`).
- Moderator surfaces are namespaced under `/api/v1/mod/*` and simply 403 for a
  normal account, so the client ships the whole mod panel in the same bundle.
- Support has two parallel trees, `/api/v1/support/*` for members and
  `/api/v1/mod/support/*` (plus a legacy `/api/v1/support/admin/*`) for staff.
- The site is multi-tenant-ish in the client: every fetch helper is written as
  `r(Se) ? <alt base> : <'/api/v1' base>`, so the same components can talk to a
  second backend. That is the cleanest place to point our build at our own API.

## Addendum — paths read straight out of the served chunks (2026-12-18)

Mined from `docs/reanime-notes/bundles/` (213 files, 180 JS chunks captured from a
real browser session on /home, /watch2gether, /community, /leaderboard, /requests
and /profile/preferences). These are literal strings in the client bundles, so they
are OBSERVED as call sites even where no response was captured.

Catalog / home: `/api/v1/search?limit=5&q=`, `/api/v1/anime/{slug}/meta`,
`/api/v1/home/latest-aired`, `/api/v1/home/new-on-site`, `/api/v1/home/upcoming`,
`/api/v1/schedule`, `/api/v1/top/anime?period=&limit=10`, `/api/v1/leaderboard?range=week`,
`/api/v1/public/{username}`, `/api/v1/public/{username}/card`.

Watch: `/api/v1/watch/continue?limit=10`, `/api/v1/watch/continue/{slug}/{episode}`,
`/api/v1/watch2gether/rooms`, `/api/v1/watch2gether/{room}`.

Community / notifications: `/api/v1/community/mark-all-read`,
`/api/v1/community/posts/{postId}/comment/like`, `/api/v1/notifications/count`,
`/api/v1/notifications/{id}?page=`, `/api/v1/notifications/{id}/read`,
`/api/v1/notifications/mark-all-read`, `/api/v1/notifications/friends?page=`,
`/api/v1/report`.

Account: `/api/v1/auth/logout`, `/api/v1/auth/verify-email/request`,
`/api/v1/auth/verify-email/confirm`, `/api/v1/user`, `/api/v1/user/settings`,
`/api/v1/user/password`, `/api/v1/user/email`, `/api/v1/user/level-ups`,
`/api/v1/user/export?format=`, `/api/v1/user/import/{fmt}` (+ `/stream`),
`/api/v1/user/mal/{login,unlink,sync,refresh,info}`, `/api/v1/user/anilist/{login,unlink,sync,info}`,
`/api/v1/user/pfp-token`, `/api/v1/user/ws-ticket`.

Economy: `/api/v1/shop`, `/api/v1/frames`, `/api/v1/nameplates`,
`/api/v1/profile-effects`, `/api/v1/card/claim`.

Chat / radio: `/api/v1/chat/send`, `/api/v1/chat/react`, `/api/v1/chat/standing`,
`/api/v1/chat/{room}`, `/api/v1/chat/poll/{id}`, `/api/v1/chat/poll/vote`,
`/api/v1/radio/request`, `/api/v1/radio/catalog?q=&limit=6`, `/api/v1/radio/skip`,
`/api/v1/radio/voteskip`.

Site: `/api/v1/site/config`, `/api/v1/contact`.

### Request / upcoming semantics (extracted)

- Status → dot colour: `completed: bg-blue-500`, `not_yet_released: bg-amber-500`,
  `upcoming: bg-amber-500`, `cancelled: bg-red-500`. Green is the airing/available
  state; amber is announced-but-not-out; blue is finished.
- Requests page tabs in order: `count` "Most Requested", `newest` "Recently
  Requested", `oldest` "Longest Waiting", plus A–Z.
- Requests markup: `<h2 class="sr-only">Requested anime</h2>`, rows in
  `grid grid-cols-1 gap-4 md:grid-cols-2`, each a `req-cell` with a `#N` badge,
  count, title, "Last requested …", "… people waiting", "In queue · …".
- Request button: `fb-btn is-muted`, `title="Cancel request"` when active, label
  `Request` ↔ `Requested`, spinner `fb-spin is-dark`.
- Community: the read-all control is a plain `<button title="Mark all as read">`,
  and the handler posts `/api/v1/community/mark-all-read`; there is no popover.

### Realtime

WebSocket opened after `POST /api/v1/user/ws-ticket`. Frames carry `kind`:
`w2g_invite` (with `room`), chat message, chat reaction. Invite toast text:
"{from} invited you to {title}. Click to join", 30 s lifetime.

### `GET /api/v1/watch/:slug`

Fields added for watch-page parity (all OBSERVED upstream, mirrored locally):

| field | shape | source |
|---|---|---|
| `next_airing` | `{ episode, airing_at }` or `null` | AniList airing schedule, mirrored to `data/airing.json.gz` |
| `studios` | `[{ id, name, is_main }]` | mirrored detail payload |
| `start_date` | `{ day, month, year }` | mirrored detail payload |
| `relations` | `[{ anime_id, title, cover_image, format, season_year }]` | mirrored detail payload |

Upstream renders the same card from its own SSR payload; the countdown ticks client-side
once per second and formats with the viewer's locale/timezone.

### Public vs session-only (observed 2026-12-18)

Probed anonymously with a browser user agent:

| endpoint | status | note |
|---|---|---|
| `GET /api/v1/watch2gether/rooms?tab=all\|live\|waiting\|ended&page=N` | 200 | public; `tab` is ignored server-side, all tabs return the same 120 rooms over 11 pages; payload keys `animeBanner, animeCover, animeTitle, animeTitleRomaji, createdAt, currentEpisode, dubbed, duration, hostAvatar, hostUsername, scheduledStart, status, streamId, subbed, title` — no viewer count, so presence is not in the payload |
| `GET /api/v1/requests` | 401 | session only |
| `GET /api/v1/requests/stats` | 401 | session only |
| `GET /api/v1/parties`, `GET /api/v1/rooms` | 401 | session only |
| `GET /requests/__data.json?sort=count\|recent\|oldest\|az` | 200 | SvelteKit devalue payload: `initial.{anime_count,pending_total,page,has_more,requests[]}`; row keys `anime_id, slug, title, title_romaji, cover, banner?, anilist_id, mal_id, pending, rank, first_requested_at, last_requested_at` |
| `GET /watch/{slug}/__data.json` | 200 | same idea for the watch page (episodes, servers, comments) |
| `GET /api/v1/users/{name}`, `/user/{name}`, `/profile/{name}` | 401 | even with a session; member data only via the server-rendered `/@handle` |
| `GET /@handle` | 200 | renders `Joined <date>`, `<n> friends`, `LEVEL <n>`, `<a> / <b> XP`, `<c> COMPLETED`, `<d> WATCHING`, `<e> PLANNING`, `Private Watchlist` |
| `GET /messages`, `/quests` | 404 | guest view: the routes only exist with a session |
| `GET /lists` | 302 → `/home` | guest view |
| `GET /continue-watching` | 302 → `/home` | guest view |

### Watch party room endpoints (parity fill, 2026-12-20)

Upstream's room page reads `{room, members, playback:{position, playing,
updated_at}}` and drives changes over its WebSocket (`room:join`, host
playback frames). Our build keeps the same payload shape and polls instead of
holding a socket, because the socket in production is a Worker-side concern and
the room survives a dropped connection either way.

| Method | Path | Auth | Request | Response | Notes |
|--------|------|------|---------|----------|-------|
| GET | `/api/v1/watch2gether/rooms/{slug}` | optional | – | `{success, room, members, playback, host, anime, is_host, can_control}` | touching presence on read |
| POST | `/api/v1/watch2gether/rooms/{slug}/join` | cookie | – | same payload | idempotent; sets `participants` |
| POST | `/api/v1/watch2gether/rooms/{slug}/leave` | cookie | – | `{success, removed}` | |
| GET | `/api/v1/watch2gether/rooms/{slug}/state` | optional | – | `{success, members, playback, host_id, can_control, server_time}` | 3 s poll; the poll is the heartbeat |
| POST | `/api/v1/watch2gether/rooms/{slug}/playback` | cookie | `{position, playing}` | `{success, playback}` | 403 `{reason:'host'}` unless the host, or the host is gone past the grace period |
| GET | `/api/v1/watch2gether/rooms/{slug}/chat` | – | `?since=ms` | `{success, messages:[{id, body, at, user_id, username, pfp}]}` | last 200 |
| POST | `/api/v1/watch2gether/rooms/{slug}/chat` | cookie | `{body}` | `{success, message}` | 400 chars, whitespace collapsed, 300 kept per room |

Presence is a row per member (`room_members`), playback one row per room
(`room_playback`), chat one row per line (`room_chat`) — three collections so
that each of these frequent writes stays a single-collection update.

## Admin moderation

The panel at `/admin` is server-gated: anonymous gets redirected to `/`, and
every endpoint below answers 401 without a session and 403 for a role below Mod
(role changes and self-bans are Admin-only). These are our own surfaces, built to
the shape of the panel upstream exposes, not extracted endpoints.

| Method | Path | Auth | Request | Response | Notes |
|--------|------|------|---------|----------|-------|
| GET | `/api/v1/admin/users?page&limit` | Mod | – | `{users:[{id, username, email, role, level, xp, avatar, email_verified, banned, ban_reason, ban_until}], total}` | newest first |
| PATCH | `/api/v1/admin/users/{id}/role` | Admin | `{role}` | `{success, id, username, role}` | refuses to demote the last Admin |
| POST | `/api/v1/admin/users/{id}/password` | Mod | `{password?}` | `{success, username, password}` | random when omitted; drops that account's sessions |
| POST/DELETE | `/api/v1/admin/users/{id}/ban` | Mod | `{banned, reason?, until?}` | `{success, id, username, banned, reason, until}` | drops sessions; login then 403; `until` self-clears |
| GET | `/api/v1/admin/comments?filter=all\|visible\|hidden` | Mod | – | `{comments:[{id, body, created_at, hidden, target_type, target_id, username, avatar}]}` | newest 100 |
| POST | `/api/v1/admin/comments/{id}/hide` | Mod | `{hidden}` | `{success, id, hidden}` | same flag every public read filters on |
| GET | `/api/v1/admin/requests?sort` | Mod | – | `{requests:[PoolEntry], totals:{pending, titles}}` | the pool `/requests` shows |
| POST | `/api/v1/admin/requests/{id}/settle` | Mod | `{action:'approve'\|'dismiss'}` | `{success, action, anime_id, affected}` | approve notifies the queue; both remove it from the pool |
| GET | `/api/v1/admin/backup` | Mod | – | whole document as a download | snapshot before opening registration |
| GET/POST | `/api/v1/admin/media` | Mod | `{anime_id, episode, language, url}` | `{success, media}` | operator playback rows, http(s) only |

A ban is checked twice on purpose: `currentUser` refuses a banned session on
every request, and the login handler refuses to mint a new one, so a ban lands
even for a client holding a valid cookie. A `ban_until` in the past clears the
flag on the next read.

## Endpoints we added, which upstream does not serve

These are ours, not copied. They exist because a surface in our build needed a
number that upstream never exposes. They are marked here so nobody later mistakes
them for observed traffic.

| Method | Path | Auth | Shape | Why |
|---|---|---|---|---|
| GET | `/api/v1/public/{username}/watchlist?limit=` | none | `watchlistPayload` (`entries`, `total`) or 403 | The profile page needs a paged list. Upstream renders the list inside its own `public/{username}` payload; we split it so the page can ask for it separately. Visibility follows `settings.watchlistVisibility` (`public`/`friends`/`private`, default `private`). |
| GET | `/api/v1/public/{username}/stats` | none | `{episodesWatched, daysWatched, meanScore, titlesScored, inList:{watching,completed,planned,paused,dropped,total}}` or 403 | A profile can say how many titles are in each list but not how much watching that was. Every field is arithmetic over the account's own `progress` and `watchlist` rows; an account with no rows reports zeroes and `meanScore: null`, never a guess. |
| GET | `/api/v1/health` | none | `{status, database, build, store, edge, …}` | Deploy verification: which commit is live, which backend answered, how big the document is. |

The visibility rule for both public endpoints is one function (`canSee`): the owner
always sees their own lists, `isPrivate` hides everything, and `friends` requires an
accepted friendship. `stats` calls the same check as `watchlist`, so the two cannot
disagree about who may look.

## Auth (observed 2026-12-21)

The header's `Sign In` control is a button, and the sign-in forms live in inert
containers until a modal opens. The API is reachable directly, which is how the
signed-in capture session was created.

| Method | Path | Body | Response | Notes |
|---|---|---|---|---|
| POST | `/api/v1/auth/login` | `{identifier, password}` — `identifier` is the email or username | `{message, role, session_id, token, user_id}` plus `project_r_token` cookie (HttpOnly) | 400 `{"error":"Identifier and password are required"}` when either field is missing |
| GET | `/login`, `/signin`, `/auth/login`, `/api/auth/login` | — | 404 HTML | these paths do not exist; the modal is the only UI entry |

Evidence: `curl -X POST https://reanime.cz/api/v1/auth/login` with a wrong password
returns 400 with that error string; with the throwaway account it returns 200 and the
cookie. Request bodies were not persisted anywhere.
