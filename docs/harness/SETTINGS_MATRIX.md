# Preferences matrix — reanime.cz vs this build

Every preference on `/profile/preferences`, extracted one at a time from the live
account and the live client bundle, then compared with what this build stores and
renders. "Sink" is where the value lives: `server` is `PATCH /api/v1/user/settings`,
`device` is `localStorage`.

Evidence: the settings screen of the live account (the throwaway account, joined
2026-07-28), the live `DEFAULT_PREFS` object inside the client bundle, and the
`localStorage`/`cookie` keys the bundle reads. Credentials are never stored here;
the extraction notes hold only what the payload and the DOM contained.

## Two default objects, and they differ

The client seeds the screen with this object before the account payload arrives.
It is what a signed-out visitor sees, so every playback toggle is off:

```
defaultLang:false, skipIntro:false, skipOutro:false, autoNext:false, autoPlay:false,
showComments:false, publicWatchlist:false, syncPercentage:80, notifLang:"all",
notifFolders:["WATCHING","REWATCHING","PLANNING","PAUSED"],
watchlistVisibility:"public", watchingVisibility:"public",
notifFriends:true, friendActivity:false, notifNews:true, pushNotifications:false
```

The account's own defaults are a different object. Measured on 2026-12-16 by
logging into the reference account and reading `GET /api/v1/user/settings`:

```
defaultLang:true, skipIntro:true, skipOutro:true, autoNext:true, autoPlay:false,
showComments:false, publicWatchlist:false, syncPercentage:80, notifLang:"all",
notifFolders:["PAUSED","PLANNING","WATCHING"],
watchlistVisibility:"private", watchingVisibility:"public",
notifFriends:true, notifNews:true, friendActivity:true
```

`src/lib/server/db.ts#defaultSettings` returns that account object, so a new
account here starts where a new account on the reference starts. The screen's
client seed stays all-off, because it is the guest view. `tests/db.test.ts`
asserts both the key set and the account values.

Two details from the same capture:

* `defaultLang` is a **boolean** in the account payload ("prefer the dub"), while
  the device blob stores the language name (`english` / `japanese`). Reading the
  account flag with `=== 'english'` is always false; the shell now coerces it.
* The sync-threshold slider renders at 80 and is `disabled` for this account —
  the value is account state, not a device dial. It is not disabled because of
  the privacy tiers: those two `tier-control` rows are separate and stay live.

The payload shape is unchanged — sixteen keys, no `pushNotifications`, no
`preferDub`:

```
GET /api/v1/user/settings  →  {
  defaultLang, skipIntro, skipOutro, autoNext, autoPlay, showComments,
  publicWatchlist, syncPercentage, notifLang, notifFolders, hideWatching,
  watchingVisibility, watchlistVisibility, notifFriends, notifNews, friendActivity
}
```

`projectSettings()` trims anything else a stored row may still hold, and
`tests/db.test.ts` asserts the key set, so the payload cannot drift silently.

The rendered screen for the signed-in account (20 `.pref-item` rows, in order):
Auto play, Auto next episode, Skip intro automatically, Skip outro automatically,
Default to Dubbed, Show comments, Dim watched episodes, Global chat, Sidebar,
Anime titles, Disable Ads, Browser Notifications, Friend activity, News, then the
watchlist tier, the watching tier and the sync threshold. Tier values read
"Nobody" and "Everyone"; the language radios read `all` / `sub` / `dub` with
`all` selected; the six folder checkboxes carry three ticks
(`PAUSED`, `PLANNING`, `WATCHING`).

Things the screen shows that are *not* account keys, and where they live instead:

| Screen control | Lives in |
|---|---|
| Browser Notifications | `Notification.permission` (the browser's own flag) |
| Disable Ads | `localStorage.disable_ads` |
| Anime titles (EN/JP) | `localStorage.project_r_romaji_titles` |
| Dim watched episodes | `localStorage.project_r_dim_watched` |
| Sidebar, Global chat | `localStorage.project_r_sidebar*`, `project_r_global_chat` |
| Tracker connections | `user.sync` behind `GET/POST /api/v1/user/sync` |
| Player zoom / christmas look | device state (`--vz`, `xmasTheme` cookie) |
| Local playback mirror | `localStorage.project_r_settings` |

The capture itself is under `docs/reanime-notes/member-capture/` (payloads with
the account's identity fields replaced by placeholders, plus the two screenshots).

## Playback

| Label | Control | Default | Sink / key | Effect | Status |
|---|---|---|---|---|---|
| Auto play | toggle | `false` | server `autoPlay` | player starts on load | matched |
| Auto next episode | toggle | `false` | server `autoNext` | next episode after the end card | matched |
| Skip intro automatically | toggle | `false` | server `skipIntro` | intro button pressed automatically | matched |
| Skip outro automatically | toggle | `false` | server `skipOutro` | outro jumped | matched |
| Default to Dubbed | toggle | `false` | server `defaultLang` | dubbed track preselected (there is no separate `preferDub` key) | matched |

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
| Browser Notifications | toggle | off unless granted | browser permission | toggle mirrors `Notification.permission`, asks on enable | matched |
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
| AniList Sync | connect / unlink card | not connected | `user.sync.anilist` via `/api/v1/user/sync` | `Connect` posts `{service:'anilist',connected:true}` | matched |
| MyAnimeList | connect / unlink card | not connected | `user.sync.mal` | device key `sync_service` mirrors the active one | matched |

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
  reflects `Notification.permission` and requests it, but never fires a push.
  The live account payload has no push key, so there is nothing to persist.

## Row behaviour, as measured (2026-12-16)

Each row was clicked on the live screen as a visitor and as the member, with the
network log and `localStorage` read before and after. The wording below is the
toast text the site shows; it is the same string this build pushes.

| # | Row | Sink | Visitor | Member | Line shown |
|---|-----|------|---------|--------|------------|
| 1 | Auto play | device + account | paints, writes the blob, no request | PATCH `{autoPlay}`, writes the blob | `Setting updated (locally)` / `Setting updated` |
| 2 | Auto next episode | device + account | as above | PATCH `{autoNext}` | same pair |
| 3 | Skip intro | device + account | as above | PATCH `{skipIntro}` | same pair |
| 4 | Skip outro | device + account | as above | PATCH `{skipOutro}` | same pair |
| 5 | Default to Dubbed | device + account | as above, blob holds `english`/`japanese` | PATCH `{defaultLang}` as a boolean | same pair |
| 6 | Show comments | account | paints and says so, stores nothing | PATCH `{showComments}` | `Setting updated (locally)` / `Setting updated` |
| 7 | Dim watched episodes | device (`project_r_dim_watched`) | paints and toasts | paints and toasts, no request | `Watched episodes will be dimmed` / `…will stay at full brightness` |
| 8 | Global chat | device (`project_r_global_chat`) | paints and toasts | same | `Global chat is on` / `Global chat is hidden` |
| 9 | Sidebar | device (`project_r_sidebar`, mirrored by `project_r_sidebar_hidden`) | paints and toasts | same | `Sidebar is on` / `Sidebar is off` |
| 10 | Anime titles | device (`project_r_romaji_titles`) | paints and toasts | same | `Titles in romaji` / `Titles in English` |
| 11 | Disable Ads | none | switch does not move, nothing written | same | none |
| 12 | Browser Notifications | `Notification.permission` | mirrors the browser, never a request | same | none (the browser owns it) |
| 13 | Friend activity | account | refuses and falls back | PATCH `{friendActivity}` | `You must be logged in to change this setting` |
| 14 | Friend requests | account (`notifFriends`) | refuses and falls back | PATCH `{notifFriends}` | same refusal |
| 15 | News | account (`notifNews`) | refuses and falls back | PATCH `{notifNews}` | same refusal |
| 16 | Language preference | account (`notifLang`) | refuses, radio stays where it landed | PATCH `{notifLang}` | `Notification language updated` |
| 17 | Watchlist folders | account (`notifFolders`) | refuses and re-ticks the box | PATCH `{notifFolders}`; refuses an empty set | `Notification folders updated` / `You must have at least one folder enabled` |
| 18 | Per-anime overrides | server, separate endpoint | dialog only for a member | `POST /api/v1/notifications/overrides` | `INFERRED` shape |
| 19 | Who can see your watchlist | account | refuses | PATCH `{watchlistVisibility}`, mirrors `publicWatchlist` | `Setting updated` |
| 20 | Who can see what you're watching | account | refuses | PATCH `{watchingVisibility}`, broadcasts `hideWatching` | `Setting updated` |
| 21 | Sync threshold | device + account | slider disabled with no tracker | PATCH `{syncPercentage}`, blob holds the number | `Setting updated` |

Three keys are the only ones a visitor is refused: `pushNotifications`,
`friendActivity`, `notifNews`. Everything else answers locally and says
`Setting updated (locally)`. The build's toggle handler, folder guard, radio
wording and toast strings were rewritten to that model; a failed write reverts
the control and says `Failed to update setting` (`Failed to update preference`
for the notification rows).

## The visitor's screen, measured (2026-12-16)

A fresh browser with empty storage, both sites, same viewport. The reference
does not hide the member groups behind the sign-in card — it renders all twenty
rows and puts a small card at the top of the column — so ours does the same.

| Reading | reanime.cz | this build |
|---|---|---|
| Rows rendered | 20 (14 switches, 1 radio row, 1 folder row, 2 tiers, 1 slider) | 20 |
| Group titles | Playback, Display, Notifications, Episode Notifications, Privacy, Tracking, Sync, Security | identical |
| Dim watched / Global chat / Sidebar | on, on, on | on, on, on |
| News / Friend activity | on, off | on, off |
| Every other switch | off | off |
| Language radio | `all` | `all` |
| Watchlist folders | Watching, Rewatching, Planning, Paused ticked | same four |
| Privacy tiers | **no** tier marked | no tier marked |
| Sync threshold | 80, disabled | 80, disabled |
| `localStorage` after load | `project_r_guest`, `project_r_xmas_hint` | identical |
| Sign-in card | small card at the top of the column | same |

Two fixes came out of that pass: the folder boxes were painted by a wiring
function nothing called (so a visitor saw six empty boxes and a member lost the
saved set on every load), and the tier control painted "Everyone" for a visitor
where the reference paints nothing.

## The member's screen, measured (2026-12-16)

A local account on a JSON-store server (never the product's database), then the
same three readings. Values match the account payload, and a row click makes
exactly one request.

| Reading | Reference member | this build |
|---|---|---|
| Rows / group titles | 20 / identical set | 20 / identical |
| Privacy tiers | `Everyone` marked in both groups | same |
| Watchlist folders | the account's saved list | the account's saved list |
| Sync threshold | 80, disabled while no tracker is linked | same |
| Sign-in card | absent | absent |
| `localStorage` on load | no `project_r_prefs` write | no `project_r_prefs` write |
| Playback row click | one `PATCH {autoPlay:true}`, blob written, `Setting updated` | identical, one call |
| Device row click | no request, own toast, `project_r_dim_watched` written | identical |
| `project_r_settings` | kept in step with the blob | kept in step |

## Where the client bundle settled open questions

The `nodes_37` chunk on the live site holds the screen's own code, and reading it
resolved four things the DOM alone could not:

* `notifFolders` seeds with four folders, not the three the account had saved.
* `syncPercentage` is one of six answers mirrored into `project_r_prefs`, and the
  screen reads the blob back over the account on load.
* `$o()` (the visibility writer) also sets `publicWatchlist` locally and posts
  `hideWatching` on a `project_r_settings` broadcast channel.
* The device rows never call the API at all — they are store writes plus a toast.

## Verified pass (2026-12-16)

`scripts/audit-settings.mjs` drives every control in the live shell, re-reads
`GET /api/v1/user/settings`, and puts the value back. 20/20 checks pass.

What the pass changed, and why:

| Finding | Fix |
|---|---|
| Privacy tiers are `role=radio` buttons inside `.tier-control`, so the wiring that looked for `input[name="watchlistVisibility"]` matched nothing and both groups were inert | the groups are wired by their `aria-label`, painted from `accountState`, and saved through `PATCH /user/settings` |
| The sync threshold slider shipped `disabled` with no handler | enabled while a tracker is linked, `syncPercentage` saved on release and mirrored into the blob, label and fill follow the value |
| `notifFriends` had no control (the payload key and the wiring map both existed, the row did not) | `Friend requests` row added beside `Friend activity` |
| `SettingsSections.svelte` was an older, smaller duplicate of the settings screen that nothing imported | deleted; `SettingsShell.svelte` is the only settings surface |
| The ad row painted and wrote a `disable_ads` key the site never writes | the row is inert and the legacy key is read-only |

`Dim watched episodes`, `Global chat`, `Anime titles` and `Disable Ads` were
re-checked across a reload, because they are device state, not account state.
`Sync threshold reflects tracker state` asserts the slider is disabled on an
account with no tracker, which is what the live screen does.
