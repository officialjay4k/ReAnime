# Settings: the row the reference has and we did not (ug000026)

The settings card (ug000018) is held, so nothing here rebuilds it. This is one row
the reference draws and our shell did not, found by `scripts/audit-settings.mjs`
and closed on its own.

## What the audit said, and what was actually wrong

Three checks failed on the first run. Two were the probe's fault and one was ours.

| Check                                  | Verdict     | Evidence                                                                                                                                                                                                                                                      |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Friend requests → notifFriends`       | probe wrong | The reference's Notifications group holds exactly three rows — Browser Notifications, Friend activity, News. `captures/prefs-in.html` has no "Friend requests" title; the words appear only inside Friend activity's description. Row dropped from the probe. |
| `Global chat → project_r_chat_visible` | probe wrong | The reference bundle only ever carries `project_r_global_chat`. The shell already wrote that key. Probe corrected to the key the site writes.                                                                                                                 |
| `Disable Ads → disable_ads`            | **ours**    | `captures/prefs-in.html` draws the row between Anime titles and Notifications: title `Disable Ads`, copy "We only show ads to keep the site running.", `aria-label="Toggle Disable Ads"`, label `Disable Ads`. Our Display group had no such row.             |

## The fix

The row is markup and nothing else, which is what the reference is: no key in the
bundle, no request, and the switch does not move. `wireToggles()` skips a row whose
title maps to no device, playback or account key, so an unwired `.pref-item` is
exactly inert.

Order after the fix, read from the live DOM:

```
Auto play, Auto next episode, Skip intro automatically, Skip outro automatically,
Default to Dubbed, Show comments, Dim watched episodes, Global chat, Sidebar,
Anime titles, Disable Ads, Browser Notifications, Friend activity, News,
Who can see your watchlist, Who can see what you're watching, Sync threshold
```

That is the reference's order, group for group.

## Evidence

| Claim                                       | Where                                                                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| every row keeps exactly one `.pref-control` | DOM probe: 17 rows, `kids:1` on all but Sync threshold, which is a slider                                                                     |
| the row is inert                            | audit check `Disable Ads stays inert` — no `ads`-ish key before or after a click, `aria-pressed` unchanged (null → null, as in the reference) |
| the rest of the shell still saves           | `node scripts/audit-settings.mjs` → **19/19**                                                                                                 |
| no layout damage                            | `ug026-settings-display-1440.png` (full page), `ug026-settings-ads-row-390.png`, `ug026-settings-ads-row-768.png`                             |
| nothing else regressed                      | `tsc --noEmit` 0 errors, `vitest` 676/676, `npm run build` exit 0                                                                             |

Run it:

```
node scripts/audit-settings.mjs http://127.0.0.1:12001 <user> <password>
```

## Note on the hold

ug000018 stays held. This change touches one row inside the shell that already
shipped; it does not start the card.
