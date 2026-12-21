# Settings and the new-user experience

Everything below was read from the live site while signed in to a throwaway
account and while signed out. Screenshots and the raw captures sit next to this
file; the account's e-mail, password and the `privateKey` the site keeps in
`localStorage` are redacted everywhere.

## Routes

`Settings` in the sidebar opens **`/profile`**. The four panes are real routes,
not client-side tabs, and every one of them renders all four sections in the
DOM — the pane you land on only decides the scroll position:

| Route | Pane | Contents |
|---|---|---|
| `/profile` | Account | Account Info, Account (profile fields), Preferences, Sync, Security |
| `/profile/preferences` | Preferences | Playback, Display, Notifications, Language, Watchlist Folders, Per-Anime Overrides, Privacy, Tracking |
| `/profile/sync` | Sync | AniList / MyAnimeList connection |
| `/profile/security` | Security | Change password, change e-mail |

The header carries `Settings` as a link, so `/settings` does not exist (404).

## Who is looking

**Signed out** the site invents a local profile:

- e-mail `guest@reanime.local`, `User ID ---`, `Status Unverified`
- chips `Local Profile` and `Guest Profile`, `Joined <date> · just now`, `Sign Out`
- a `project_r_guest` uuid in `localStorage`; the only cookie is `APP_LOCALE`
- the account, sync and security panes are replaced by a lock panel that reads
  *"Please connect your account to edit your profile."* with a `Sign In` button

A guest can still change playback, display and language preferences. The
device-only ones persist immediately; the account ones silently do nothing.

**Signed in** the session is the httpOnly cookie `project_r_token` (74 chars,
`Path=/`) and a `project_r_auth` blob in `localStorage`:

```json
{ "token": "httpOnly", "userId": "…", "username": "…", "pfp": "", "frame": null,
  "plate": null, "role": "User", "privateKey": "<redacted>" }
```

`POST /api/v1/auth/login` takes `{ "identifier": …, "password": … }` and answers
`200` with `{success:true, session:{sessionId,userId}, user:{…}}` plus the
cookie. The sign-in dialog also carries a Cloudflare Turnstile widget
(`cf-turnstile-response`) and offers sign-up, password reset and OTP forms.

After sign-in the page fans out: `/api/v1/user`, `/api/v1/notifications/count`,
`/api/v1/user/settings`, `/api/v1/friends/requests`,
`/api/v1/friends/presence-grant`, `/api/v1/public/<username>/card`,
`/api/v1/user/level-ups`, `/api/v1/user/mal/info`, `/api/v1/user/anilist/info`,
`/api/v1/user/notification-overrides`.

## Preferences, row by row

`scope` is where the value lives: `device` = `localStorage`, `account` =
`PATCH /api/v1/user/settings`. `default` is what a brand-new visitor sees.

### Playback

| Row | Description | Chip | Scope | Key | Default |
|---|---|---|---|---|---|
| Auto play | Automatically start playing when you navigate to a watch page. | Auto play | device | `project_r_prefs.autoPlay` | off |
| Auto next episode | Automatically play the next episode when the current one finishes. | Auto next episode | device | `project_r_prefs.autoNext` | off |
| Skip intro automatically | Automatically skip intro sequences when detected. | Skip intro automatically | device | `project_r_prefs.skipIntro` | off |
| Skip outro automatically | Automatically skip outro/ending sequences when detected. | Skip outro automatically | device | `project_r_prefs.skipOutro` | off |
| Default to Dubbed | When available, prefer dubbed audio over subbed. | Prefer Dub | device | `project_r_prefs.defaultLang` (`"english"` / `"japanese"`) | off → `english` |

`project_r_prefs` is a JSON object holding only the playback keys, and it is
written one key at a time:

```
- → {"autoPlay":true}
{"autoPlay":false} → {"autoPlay":false,"autoNext":true}
… + {"defaultLang":"japanese"}
```

### Display

| Row | Description | Chip | Scope | Key | Default |
|---|---|---|---|---|---|
| Show comments | Display the comments section on the watch page. | Show comments | account | `showComments` | off |
| Dim watched episodes | Fade out episodes you've finished in the episode list. Applies to this device only. | Dim watched episodes | device | `project_r_dim_watched` (`"0"`/`"1"`) | **on** |
| Global chat | Show the chat bar at the bottom of every page, with the room and radio. Applies to this device only. | Show global chat | device | `project_r_global_chat` (`"0"`/`"1"`) | **on** |
| Sidebar | Show the navigation sidebar on the left of the screen on desktop. Applies to this device only. | Show sidebar | device | `project_r_sidebar` (`"0"`/`"1"`) | **on** |
| Anime titles | Show anime titles in Japanese (romaji) instead of English. Applies to this device only. | Romaji titles | device | `project_r_romaji_titles` (`"0"`/`"1"`) | off |
| Disable Ads | We only show ads to keep the site running. | Disable Ads | — | (no key observed; the toggle does not move for a guest) | off |

The device keys are written only when the value leaves the default, and the
absent key means "on" for the three that default on.

### Notifications

| Row | Description | Chip | Scope | Key | Default |
|---|---|---|---|---|---|
| Browser Notifications | Receive alerts when new episodes air or any community activities happen. | Enable Push Notifications | account | — | off |
| Friend activity | Friend requests, room invites and friend post alerts. | Friend activity | account | `friendActivity` | off |
| News | Alerts when news is posted about an anime on your list. | News | account | `notifNews` | **on** |
| Episode Notifications | Choose which episode releases and watchlist statuses trigger notifications for you. | — | account | `notifFolders`, per-anime overrides | locked for guests (`lock-overlay`) |

`PATCH /api/v1/user/settings` sends one key at a time:
`{"showComments":false}`, `{"notifNews":true}`, `{"friendActivity":true}`.

### Language and watchlist folders

| Row | Options | Scope | Key | Default |
|---|---|---|---|---|
| Language Preference | All (Sub & Dub) / Subbed Only / Dubbed Only — `input[type=radio][name=notifLang]`, values `all` / `sub` / `dub` | account | `notifLang` | `all` |
| Watchlist Folders | Watching, Rewatching, Planning, Paused, Completed, Dropped — `input[type=checkbox].custom-checkbox` | account | `notifFolders` (`["PAUSED","PLANNING","WATCHING"]` on the account inspected) | all six for a guest, disabled |

Both rows render at `opacity-30` with `disabled` inputs for a guest.

### Per-Anime Overrides

*"No overrides yet — set one from any anime page with the bell button."* The
list is `GET /api/v1/user/notification-overrides`, paged with `nextCursor`, each
row `{animeId, slug, mode, updatedAt, …}` where `mode` is `off` / `all` /
`new` (values seen: `off`).

### Privacy

| Row | Description | Options | Key | Default |
|---|---|---|---|---|
| Who can see your watchlist | Shown on your profile. Friends means people you have added. | Everyone / Friends / Nobody | `watchlistVisibility` (`public`/`friends`/`private`) | none selected for a guest; `private` on the inspected account |
| Who can see what you're watching | Your live "now watching" line on your profile and on the Friends page. | Everyone / Friends / Nobody | `watchingVisibility` | none for a guest; `public` on the inspected account |

`hideWatching` travels with `watchingVisibility` in the payload. The chip under
each row summarises the choice: `Anyone can see it`, `Only you`.

### Tracking

| Row | Description | Control | Key | Default |
|---|---|---|---|---|
| Sync threshold | The watch percentage required to mark an episode as watched on AniList and MyAnimeList. | `input[type=range]`, 80 | `syncPercentage` | 80, locked (`lock-overlay`) until AniList or MyAnimeList is connected |

## `GET /api/v1/user/settings`

```json
{
  "defaultLang": true,
  "skipIntro": true,
  "skipOutro": true,
  "autoNext": true,
  "autoPlay": false,
  "showComments": true,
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

`defaultLang` is a boolean on the account and a language string on the device.
`publicWatchlist` is the legacy spelling of `watchlistVisibility`, still present.

## Markup contract

```
.pref-grid
  .pref-group-title            "Playback" / "Display" / …
  .pref-item[.pref-guest][.pref-full][.opacity-30]
    .pref-desc > h3 + p
    .pref-control
      button.toggle-switch[.active][aria-label="Toggle <row>"]
        span.toggle-thumb[.active]
      span.pref-label          the chip: "Prefer Dub", "Show sidebar", …
      .tier-control[role=radiogroup][aria-label="<row>"]
        .tier-seg[style="--i: 0"]
          span.tier-thumb[aria-hidden=true]
          button.tier-btn[role=radio][aria-checked=true|false]   (lucide icon + label)
      .lock-overlay > .lock-overlay-content > .lock-icon-circle
```

`active` on the `button.toggle-switch` is the on state. A row that needs an
account carries `.lock-overlay`; a row that is merely disabled carries
`.opacity-30` and disabled inputs.

## Evidence

| File | What |
|---|---|
| `profile-1440.png` | `/profile` signed out |
| `profile_preferences-1440.png`, `preferences-390.png` | preferences at both widths |
| `profile_sync-1440.png`, `profile_security-1440.png` | the other panes |
| `preferences-signed-in-1440.png` | preferences with a session |
| `settings-capture.json` | text, inputs and storage for all four routes |
| `signed-in-preferences.json` | `/api/v1/user`, `/api/v1/user/settings`, overrides and every row's state |

## What our build still owes

Read against `SettingsShell.svelte` on 2026-12-21:

1. Device preferences live in one blob (`project_r_settings`) instead of the
   reference's `project_r_prefs` + one scalar key per device row.
2. `preferDub` is a boolean; the reference stores `defaultLang`
   (`"english"`/`"japanese"`).
3. A `Friend requests` row exists that the reference does not have.
4. The privacy rows show chips and a selected value for guests; the reference
   selects nothing until an account answers.
5. `PATCH /api/v1/user/settings` has to accept one key at a time, which is how
   the reference writes every account preference.
