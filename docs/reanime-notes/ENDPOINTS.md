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
  handlers, 429 with `Retry-After` on the auth + comment buckets.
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
| GET/POST | `/api/v1/friends/requests` | request inbox | cookie | `{id,action:accept\|decline}` | `{success}` | OBSERVED |
| POST | `/api/v1/friends/presence-grant` | presence channel | cookie | – | `{success,token}` | INFERRED |
| GET | `/api/v1/messages` | `/messages` | cookie | `?thread` | `{threads:[...], messages:[{id,from,body,at,read}]}` | OBSERVED |
| POST | `/api/v1/messages/send` | composer | cookie | `{to,body,thread_id?}` | `{success,message}` | OBSERVED |
| GET/POST | `/api/v1/messages/thread` | thread open | cookie | `{with}` | `{thread,messages}` | OBSERVED |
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
