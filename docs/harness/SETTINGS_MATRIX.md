# Preferences matrix — reanime.cz vs this build

Every preference on `/profile/preferences`, extracted one at a time from the live
account and the live client bundle, then compared with what this build stores and
renders. "Sink" is where the value lives: `server` is `PATCH /api/v1/user/settings`,
`device` is `localStorage`.

Evidence: the settings screen of the live account (`itzjay4kyt@gmail.com`, joined
2026-07-28), the live `DEFAULT_PREFS` object inside the client bundle, and the
`localStorage`/`cookie` keys the bundle reads. Credentials are never stored here;
the extraction notes hold only what the payload and the DOM contained.

## New-account defaults (source of truth)

The bundle seeds the screen with this object before the account payload arrives:

```
defaultLang:false, skipIntro:false, skipOutro:false, autoNext:false, autoPlay:false,
showComments:false, publicWatchlist:false, syncPercentage:80, notifLang:"all",
notifFolders:["WATCHING","REWATCHING","PLANNING","PAUSED"],
watchlistVisibility:"public", watchingVisibility:"public",
notifFriends:true, friendActivity:false, notifNews:true, pushNotifications:false
```

`src/lib/server/db.ts#defaultSettings` returns exactly this, plus the extras this
build needs (`dimWatched`, `romajiTitles`, `zoom`, `xmasTheme`, `syncService`,
`syncAnilist`, `syncMal`). `tests/db.test.ts` asserts the shared keys, so a default
cannot drift silently.

## Playback

| Label | Control | Default | Sink / key | Effect | Status |
|---|---|---|---|---|---|
| Auto play | toggle | `false` | server `autoPlay` | player starts on load | matched |
| Auto next episode | toggle | `false` | server `autoNext` | next episode after the end card | matched |
| Skip intro automatically | toggle | `false` | server `skipIntro` | intro button pressed automatically | matched |
| Skip outro automatically | toggle | `false` | server `skipOutro` | outro jumped | matched |
| Default to Dubbed | toggle | `false` | server `defaultLang` | dubbed track preselected | matched |

The player itself reads `project_r_settings` from `localStorage` (that is what the
original does too), so the settings screen mirrors the account values into that key
on save and once on mount for a device that has never opened settings.

## Display

| Label | Control | Default | Sink / key | Notes | Status |
|---|---|---|---|---|---|
| Show comments | toggle | `false` | server `showComments` | hides the watch-page comment thread | matched |
| Dim watched episodes | toggle | `true` | device `project_r_dim_watched` | per device, per the live copy | matched |
| Global chat | toggle | `true` | device `project_r_global_chat` | chat bar with room and radio | matched |
| Sidebar | toggle | `true` | device `project_r_sidebar_hidden` (inverted) | desktop navigation | matched |
| Anime titles | toggle | `false` | device `project_r_romaji_titles` | romaji instead of English | matched |
| Disable Ads | toggle | `false` | device `disable_ads` | "we only show ads to keep the site running" | matched |

## Notifications

| Label | Control | Default | Sink / key | Notes | Status |
|---|---|---|---|---|---|
| Browser Notifications | toggle | `false` | server `pushNotifications` | permission prompt on enable | matched |
| Friend activity | toggle | `false` | server `friendActivity` | requests, room invites, friend posts | matched |
| News | toggle | `true` | server `notifNews` | news about titles on your list | matched |
| Episode Notifications → Language Preference | radios `all`/`sub`/`dub` | `all` | server `notifLang` | "All (Sub & Dub)", "Subbed Only", "Dubbed Only" | matched |
| Watchlist Folders | 6 checkboxes `WATCHING`,`REWATCHING`,`PLANNING`,`PAUSED`,`COMPLETED`,`DROPPED` | first four | server `notifFolders` (uppercase array) | which folders raise alerts | matched (checkboxes were inert before this pass) |
| Per-Anime Overrides | `Manage` link | — | server per-title rules | count line reads "N anime ignores the rules above" | matched |

## Privacy

| Label | Control | Default | Sink / key | Notes | Status |
|---|---|---|---|---|---|
| Who can see your watchlist | radios `public`/`friends`/`private` | `public` | server `watchlistVisibility` | option notes: "Anyone can see it", "Only people you've added", "Only you" | matched |
| Who can see what you're watching | radios `public`/`friends`/`private` | `public` | server `watchingVisibility` | the live "now watching" line | matched |

`publicWatchlist` is the legacy boolean alias the original still returns; this build
keeps it in the payload for shape parity and derives it from
`watchlistVisibility === 'public'`.

## Tracking / Sync

| Label | Control | Default | Sink / key | Notes | Status |
|---|---|---|---|---|---|
| Sync threshold | range slider 0–100 | `80` | server `syncPercentage` | label reads "80%" and the note names AniList and MyAnimeList | matched |
| AniList Sync | connect / unlink card | not connected | server `syncAnilist`, `syncService` | `Connect` opens the OAuth hand-off | matched |
| MyAnimeList | connect / unlink card | not connected | server `syncMal` | device key `sync_service` mirrors the active one | matched |

## Data management

Export / import / download in three formats: `JSON (Re:ANIME)`, `XML (MyAnimeList)`,
`Plain Text` ("Simple list format (legacy Re:ANIME)"). Labels now match the live
wording, including the `Re:ANIME` colon.

## Security

Current password, new password, confirm, `Change Password`; `Change Email Address`
with new email + `Verify Password`. Validation and messages come from
`POST /api/v1/user/password` and `POST /api/v1/user/email`.

## Account

Avatar upload (`JPEG, PNG, GIF, WEBP`, max 1MB), username (3–10 alphanumeric),
display name (32 chars), bio (500 chars), website, `Save Changes`, `Sign Out`,
`Verify Email` while unverified, `Synced To Cloud` badge, `User ID`, `Email`,
`Status`, `Joined <date> · <ago>`.

This pass fixed the account pane: the layout now hands the shell the signed-in
user's own record (email included, the same thing `GET /api/v1/user` returns), and
the joined line reads `joinDate` — the payload key the original uses — instead of a
key that never existed.

## Storage keys (device)

| Key | Meaning |
|---|---|
| `project_r_sidebar` | sidebar open/closed |
| `project_r_sidebar_hidden` | sidebar hidden flag |
| `project_r_sidebar_more` | "More" group expanded |
| `project_r_global_chat` | global chat bar visible |
| `project_r_romaji_titles` | romaji titles |
| `project_r_xmas_theme` | christmas look |
| `project_r_dim_watched` | dim finished episodes |
| `project_r_watched:<id>` | watched episode ids per title, 5% threshold, max 200 |
| `project_r_settings` | the player's preference mirror |
| `disable_ads` | ads hidden |
| `sync_service` | active tracker |
| `sideDock` (cookie) | sidebar dock variant |

## Unknowns

* The exact XP curve behind `notifFriends` and friend-activity alerts is not
  observable from the account; the flag itself is.
* Per-anime notification overrides are stored server-side; the live write shape
  (`/api/v1/notifications/overrides`) is `INFERRED` from the manage dialog.
* Push notifications need a real service worker push subscription; this build
  stores the preference and requests permission but never fires a push.
