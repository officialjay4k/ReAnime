# Watch page, player and subtitles

## The watch route's own calls

On top of the shared shell, `/watch/[slug]` makes six requests:

```
GET  /api/v1/anime/{slug}/rating                       {animeId, average, count, userScore}
GET  /api/v1/anime/comments/{slug}/{ep}?page=1&sort=new
GET  /api/thumbnails/{anilistId}?mal={malId}           {success, thumbnails:{"1":"…","2":"…"}}
GET  /api/flix/{anilistId}/{ep}?mal={malId}            the stream resolver
GET  /api/v1/anime/{slug}/recommendations
GET  /api/v1/user/ws-ticket?scope=watch                second socket for sync
```

Note the two hosts of endpoints: `/api/flix` and `/api/thumbnails` sit outside
`/api/v1` and take numeric ids, while everything else is slug-based.

## Stream resolver

```json
{"success": true,
 "servers": [
   {"$id":"hd1-7rxfwyp79aob-sub","serverName":"HD-1",
    "dataLink":"https://flixcloud.cc/e/<id>?v=1","dataType":"sub",
    "continue":false,"softsub":false,"hardsub":false}
 ]}
```

- One entry per server, `serverName` is the label the UI shows ("HD-1"),
  `dataType` is `sub` or `dub`, and `$id` is `<server>-<id>-<type>`.
- `softsub` / `hardsub` tell the UI whether subtitles are tracks in the file or
  burned in; the subtitles guide exists because the first English track is often
  signs-only.
- `dataLink` points at a third-party embed. Playback is an iframe to that host,
  not HLS played by the site's own player. We will not relay or scrape it —
  our build wires the same shape to public test streams.
- `continue` marks a resume-capable server.

`/api/thumbnails/{anilistId}` returns per-episode preview images keyed by episode
number, served from the provider CDN (`fetch8.flixcloud.cc/thumbnail/<uuid>`), used
for the seek-bar hover previews.

## Comments

```
GET    /api/v1/anime/comments/{animeId}/{ep}?page&sort&nid&cid
GET    /api/v1/anime/comments/{animeId}/{ep}?parent_id={commentId}&page={n}
POST   /api/v1/anime/comment          {anime, ep, content, spoiller, parentCommentId}
POST   /api/v1/anime/comment/like     {commentId, likeState: "like"|"dislike"|"none"}
DELETE /api/v1/anime/comment/{id}
POST   /api/v1/anime/comment/hide     {commentId}
POST   /api/v1/anime/comment/pin      {commentId}
```

The POST body key really is spelled `spoiller`. A comment row:

```json
{"id":"…","author":"…","authorId":"…","authorPfp":"…","authorFrame":"…",
 "author_level":23,"author_role":"USER","time":"2h ago","created_at":"…",
 "content":"…","parentCommentId":"","reply_count":0,"replies":[],
 "likes":0,"isLiked":false,"isUnliked":false}
```

Page envelope: `{comments, has_more, sort, total_comments, total_root_comments,
targetCommentId}`. `nid` / `cid` deep-link a notification to one comment.

## Player chrome (from the guide and the DOM)

- Controls: play/pause, skip ±10 s, volume, time, quality, subtitle menu, audio
  track, settings gear, fullscreen, PiP, report.
- The settings menu holds **Subtitles**, **Subtitle Size**, **Subtitle Quality**,
  **Audio Tracks** (Native/English), and playback speed.
- Subtitle tracks are listed with their index (`English (Track 4)`,
  `English (Dubtitle(AI))`), each with a plus button to stack a second track.
  Off is shown with the active bar. The pick persists per episode, and the next
  episode starts from the first track again.
- Gear position: bottom-right of the control bar on wide screens, top-right of
  the video on phones and small windows.
- User settings that feed the player: `skipIntro`, `skipOutro`, `autoNext`,
  `autoPlay`, `defaultLang`, `syncPercentage`, `showComments`.
- `/sample-player` is their own interactive harness for playback behaviour —
  worth mirroring as our dev route.

## Watch2Gether

```
GET  /api/v1/watch2gether/rooms                    {data:{page, rooms[], total, total_pages}}
POST /api/v1/watch2gether/create
GET  /api/v1/watch2gether/{slug}                   room state
GET  /api/v1/watch2gether/{slug}/host-grant        host authorisation
```

Room row: `{animeBanner, animeCover, animeTitle, animeTitleRomaji, createdAt,
currentEpisode, dubbed, subbed, duration, hostAvatar, hostUsername,
scheduledStart, status, streamId}`. Voice runs over Tencent TRTC
(`/api/v1/user/trtc-sig`), not the site's own socket.
