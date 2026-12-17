# Realtime protocol

Observed by attaching to the socket the app opens on every page.

## Connection

```
wss://realtime.reanime.cz/ws?ticket=<ticket>
```

The ticket comes from `GET /api/v1/user/ws-ticket` (JSON `{"ticket":"…"}`), and
the app also takes `?scope=watch` for the watch page's second socket. Signed-out
visitors connect with `?guest=<uuid>` from `localStorage.project_r_guest` instead
of a ticket.

Host selection: the client builds a candidate list of `wss://<host>/ws` from the
current hostname plus a configured list, remembers the one that worked in
localStorage, and falls back through the rest on failure. A bare `GET /ws`
without a ticket answers `400 text/plain`, so the socket only opens with valid
credentials.

## Client → server

| Frame | When |
|---|---|
| `{"event":"ping"}` | heartbeat, roughly every 25 s; server answers `pong` |
| `{"event":"subscribe_chat","data":{"since":0}}` | on connect; `since` is the last `seq` the client holds, `0` for a full backlog |
| `{"event":"watch_friends","data":{"grant":"<grant>"}}` | on connect; grant from `GET /api/v1/friends/presence-grant`, so the server can push friends' viewing state |
| `{"event":"set_auth","data":{"ticket":"<ticket>"}}` | after the `hideWatching` setting flips, to re-authorise the socket |

## Server → client

| Frame | Payload |
|---|---|
| `pong` | — |
| `chat_batch` | `{epoch, messages:[…]}` — backlog and live messages, appended by `seq` |
| `chat_presence` | either `{online:<int>}` (site-wide) or `{present:[usernames]}` (who is in the room) |
| `watching_count_update` | `{animeId, count, users:[{username, role, pfp}]}` — the live "N watching" counter on a watch page or party room. `users` is present on the first frame and omitted when the count changes without membership changing. |

A live `chat_presence` sample read `{"online":136591}` — the global online counter
is a real number from this frame, not a computed figure.

## Chat message shape

```json
{
  "id": "94b6beb388602974",
  "seq": 1684868,
  "name": "☆𝘛𝘰𝘺𝘪𝘯☆",
  "username": "Toyin",
  "color": "#d8639a",
  "text": "…",
  "at": 1797544422289,
  "pfp": "https://static.reanime.to/uploads/Toyin.gif?t=…",
  "frame": "ki_energy",
  "plate": "seraph",
  "level": 55,
  "role": "USER",
  "replyTo": {"id":"49c29d5f844c8243","name":"","text":"","deleted":true}
}
```

`color` is assigned per user (stable hash of the username — the bundle computes
`o*31 + charCode` over the username, seeded by the user id). `seq` is monotonic
per room and is the resume cursor. `frame` and `plate` are cosmetic ids resolved
against `/api/v1/frames` and `/api/v1/nameplates`.

## Presence and viewing state

- `GET /api/v1/chat/standing` → `{"state":"…"}` — the member's standing in chat
  (used for automod/timeout display).
- `GET /api/v1/friends/presence-grant` — a signed grant string of the form
  `<username>|<expiry>||<hmac>` that authorises `watch_friends` pushes.
- `GET /api/v1/watch2gether/{slug}/host-grant` — the same idea for a party host.
- `POST /api/v1/friends/presence-grant` — re-issue the grant.

## Other realtime-adjacent channels

- **Web Push**: `GET /api/v1/notifications/vapid-public-key` → `{publicKey}`,
  then `POST /api/v1/notifications/subscribe` with the `PushSubscription` JSON.
  `sw.js` renders the notification with `icon /apple-touch-icon.png`,
  `badge /favicon-32x32.png` and opens `data.url` on click.
- **Watch2Gether voice** uses Tencent TRTC, not the socket: the client fetches
  `GET /api/v1/user/trtc-sig` and `POST /api/v1/radio/token`, then talks to
  `wss://trtc.rtc.qq.com` / `wss://webrtc.qq.com`. The guide
  `/guides/watch2gether-voice` documents the user-facing side.
- **Chat REST fallback**: `POST /api/v1/chat/send`, `POST /api/v1/chat/react`,
  `POST /api/v1/chat/poll/vote`, `GET /api/v1/chat/{id}` — used when the socket
  is unavailable.

## Moderation hooks on the same surface

`/api/v1/mod/chat/{overview,state,log,lift,strikes,restore,history,evidence,users}`
plus `POST /api/v1/chat/ipunban`. Automod lives at
`/api/v1/mod/automod/scan`, `/api/v1/mod/automod/scan/act` and
`/api/v1/mod/moderation/rules` (+ `/test`, `/recensor`).

## Party rooms

Opening `/watch2gether/[slug]` reuses the same socket with the host grant from
`GET /api/v1/watch2gether/{slug}/host-grant`, then emits
`watching_count_update` for the room's anime. Room state itself comes from REST:

```json
{"success": true,
 "data": {"animeId":"…","animeTitle":"…","animeTitleRomaji":"…","animeCover":"…",
          "animeBanner":"…","animeFormat":"TV","animeYear":2026,
          "animeRating":"…","animeDuration":24,
          "episodeId":"…","currentTime":0,
          "hostId":"…","hostUsername":"…","hostPfp":"…"}}
```

`currentTime` is what makes "Synced to host" work: the host's position is
authoritative, guests follow it, and the room shows "Host away · not synced" when
the host socket drops. Voice is separate (TRTC), and a `BroadcastChannel` keeps
two tabs of the same browser from claiming the mic twice.
