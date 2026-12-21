# A real login on reanime.cz, and what a new account holds

Captured 2026-12-16 against the live site with the owner-provided throwaway
account. Screenshots, response shapes and the API log sit next to this file in
`login-capture/`. E-mail, password, session token and `private_key` are
redacted everywhere.

## How the session was opened

`POST /api/v1/auth/login` with `{ "identifier": <e-mail>, "password": <password> }`
answers `200` and sets the httpOnly `project_r_token` cookie:

```json
{
  "message": "Logged in successfully",
  "private_key": "<redacted, 64 hex chars>",
  "role": "User",
  "session_id": "<redacted>",
  "token": "<redacted JWT>",
  "user_id": "6a691ea7b8c0161bead7"
}
```

The answer is **flat** — no `success`, no nested `session`/`user` object. The
client then stores `project_r_auth` in `localStorage` with `token: "httpOnly"`,
the `user_id`, `role` and `private_key`, and fills the name and avatar from
`GET /api/v1/user`.

Bad credentials answer `401 { "error": "Invalid credentials" }`.

The visible header button could not be driven headlessly: at 1440 the landing
page exposes no element whose text is "Sign In" (`00-landing-1440.png`), so the
login was made against the same endpoint the dialog calls. The dialog markup was
captured earlier and lives in `../settings-capture.json`.

## Creating a second account: not possible from here

`POST /api/v1/auth/register` with `{ identifier, password, username }` answers
`401 { "error": "Unauthorized Access" }` — registration is gated (Cloudflare
Turnstile in the dialog, and the endpoint refuses a bare POST). A plus-address
of the mailbox (`…+probe1@gmail.com`) is likewise refused. Approaches tried:

1. Bare `POST /api/v1/auth/register` → 401 Unauthorized Access.
2. Same with a plus-address of the provided mailbox → 401.
3. Reading the sign-in dialog's register tab → it carries the Turnstile widget,
   which cannot be solved headlessly.

So the recorded defaults below come from the provided account plus the guest
seed the client bundle uses, and the account's preferences were reset to those
defaults after capture so the surface is a new-user surface.

## `GET /api/v1/user`

```json
{
  "success": true,
  "session": { "sessionId": "<redacted>", "userId": "6a691ea7b8c0161bead7" },
  "user": {
    "id": "6a691ea7b8c0161bead7",
    "username": "itzjay4kTV",
    "name": "itzjay4kTV",
    "displayName": "",
    "email": "<redacted>",
    "emailVerified": false,
    "role": "User",
    "pfp": "",
    "banner": "",
    "bio": "",
    "website": "",
    "timezone": "",
    "avatarFrame": "",
    "nameplate": "",
    "profileEffect": "",
    "profileEffectOptions": null,
    "showOnlineStatus": false,
    "isPrivate": false,
    "titleSeen": "",
    "joinDate": "2026-07-28T21:27:03.71Z",
    "ago": "4 months ago"
  }
}
```

Every unset field is an empty string, not `null` — the profile page renders the
same shape it would for a fresh account, and `ago` is a server-rendered
humanised age that the client prints verbatim.

## `GET /api/v1/user/settings` (verbatim)

```json
{
  "defaultLang": true,
  "skipIntro": true,
  "skipOutro": true,
  "autoNext": true,
  "autoPlay": false,
  "showComments": false,
  "publicWatchlist": false,
  "syncPercentage": 80,
  "notifLang": "all",
  "notifFolders": ["PAUSED", "PLANNING", "WATCHING"],
  "hideWatching": false,
  "watchingVisibility": "public",
  "watchlistVisibility": "private",
  "notifFriends": true,
  "notifNews": true,
  "friendActivity": true
}
```

Two things this settles:

* **`defaultLang` is a boolean on the account** (`true` = prefer the dub), while
  the device key `project_r_prefs.defaultLang` holds the same answer as a
  language string (`"english"` / `"japanese"`). Toggling the dub row while
  signed in writes both: `PATCH {"defaultLang": false}` and
  `project_r_prefs = {"defaultLang":"japanese"}`.
* **`showComments` is false** for the account, and the watch page renders the
  comment thread regardless — flipping the flag true and back left the same 16
  comment nodes in place.

`PATCH /api/v1/user/settings` takes one key at a time, in account form:

| Row | Body |
|---|---|
| Auto play | `{"autoPlay":true}` |
| Skip intro | `{"skipIntro":false}` |
| Default to Dubbed | `{"defaultLang":false}` |
| Show comments | `{"showComments":false}` |
| News | `{"notifNews":true}` |
| Friend activity | `{"friendActivity":true}` |

## Counters and small endpoints

```json
GET /api/v1/notifications/count
{ "success": true, "anime": 29, "community": 0, "friends": 0, "system": 0, "total": 29 }

GET /api/v1/user/level-ups    { "levels": [] }
GET /api/v1/friends/requests  { "success": true, "incoming": [], "outgoing": [] }
GET /api/v1/user/anilist/info 404 { "error": "No AniList account linked" }
GET /api/v1/user/mal/info     404 { "error": "No MyAnimeList account linked" }
GET /api/v1/user/notification-overrides
{ "nextCursor": "", "overrides": [ { "animeId", "slug", "mode": "off", "updatedAt", "title": {…}, "coverImage": {…} } ] }
```

The header prints `total` as the bell badge and `anime` separately; the site
config, schedule, top anime, continue-watching, community unread count and a
WebSocket ticket are fetched on every signed-in page load.

## Routes

| Route | Status | Note |
|---|---|---|
| `/home` | 200 | app shell with search, language switch, counters |
| `/profile` | 200 | Account pane |
| `/profile/preferences` | 200 | Preferences pane |
| `/watchlist` | 200 | "Manage and organize your anime journey" |
| `/shop` | 200 | "Spend your Selenite on exclusive avatar frames, col…" |
| `/quests` | **404** | quests are not at this path |

## Storage after login

`localStorage` keys: `project_r_auth`, `project_r_guest`, `project_r_xmas_hint`.
`project_r_prefs` is absent until a playback row is touched.

Cookies: `project_r_token` (httpOnly, `Path=/`) and `APP_LOCALE`.

## Screenshots

`login-capture/00-landing-1440.png`, `02-signed-in-home-1440.png`,
`10-home-1440/768/390.png`, `11-profile-1440/768/390.png`,
`12-preferences-1440.png`, `13-watchlist-1440.png`, `14-shop-1440.png`.

Text dumps of each page sit beside them (`*-text.txt`).
