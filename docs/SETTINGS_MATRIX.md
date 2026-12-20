# Settings matrix

Upstream's `/settings` page was captured with its controls intact, and the
toggle metadata below is copied verbatim from the settings chunk the browser
loaded (`nodes_37.*.js`), so the copy, the groups and the defaults are theirs,
not ours.

## Keys upstream ships

Default object as found in the bundle:

```js
{defaultLang:false, skipIntro:false, skipOutro:false, autoNext:false,
 autoPlay:false, showComments:false, publicWatchlist:false, syncPercentage:80,
 notifLang:"all", notifFolders:["WATCHING","REWATCHING","PLANNING","PAUSED"],
 watchlistVisibility:"public", watchingVisibility:"public",
 notifFriends:true, friendActivity:false, notifNews:true}
```

`publicWatchlist` and `hideWatching` are **mirrors**, not controls: when either
visibility picker saves, upstream sets the matching boolean and posts both to a
`BroadcastChannel("project_r_settings")` so other tabs and the player's
`localStorage` fast path follow along.

## Parity table

| Key | Group | Upstream copy | Our control | Persists via | State |
|---|---|---|---|---|---|
| `autoPlay` | playback | "Auto play" | toggle | `PATCH /user/settings` | matches |
| `autoNext` | playback | "Auto next episode" | toggle | same | matches |
| `skipIntro` | playback | "Skip intro automatically" | toggle | same | matches |
| `skipOutro` | playback | "Skip outro automatically" | toggle | same | matches |
| `defaultLang` | playback | "Default to Dubbed" | toggle | same | matches |
| `showComments` | display | "Show comments" | toggle | same | matches |
| — (browser prompt) | notifications | "Browser Notifications" / "Enable Push Notifications" | toggle that calls `Notification.requestPermission()` | browser only | matches: the row is a permission prompt, not a stored preference |
| `friendActivity` | notifications | "Friend activity" | toggle | same | matches |
| `notifNews` | notifications | "News" | toggle | same | matches |
| `notifFriends` | notifications | "Friend requests" | toggle | same | wired this pass |
| `notifLang` | notifications | radio group | radios | same | matches |
| `notifFolders` | notifications | folder checkboxes | checkboxes | same | matches |
| `syncPercentage` | sync | range 80 | slider | same | matches |
| `watchlistVisibility` | privacy | select | select + `publicWatchlist` mirror | same | matches |
| `watchingVisibility` | privacy | select | select + `hideWatching` mirror | same | matches |

Verified against the running build: 17 keys returned, the mirrors flip in both
directions on PATCH, and `pushNotifications` round-trips.

## Device-local preferences

The same page also carries preferences that never leave the browser —
`dimWatched`, `globalChat`, `sidebar`, `romaji`, `disableAds`. Upstream keeps
them in `localStorage` under `project_r_settings`; ours do the same and are
written by the same toggle handler.

## Known differences

- The push toggle asks the browser for permission and mirrors
  `Notification.permission`; nothing is stored server-side, because our
  deployment has no push backend. The
  toggle is honest about this: it only reflects `Notification.permission`.
- Cross-tab propagation uses `BroadcastChannel("project_r_settings")` for the
  visibility mirrors; the other device-local keys are read on load rather than
  live, which matches what the capture showed.
