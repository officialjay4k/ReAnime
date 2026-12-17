# Moderation, roles and the risk system

The whole moderator surface ships in the same bundle as the public site, gated by
role. Everything below is visible in the client; only the role check hides it.

## Roles

`USER`, `MODERATOR`, `SUPER_MOD` (the strings `MODERATOR` and `SUPER_MOD` are
literal in the shell), plus `ADMIN` implied by the admin-only support tree.
The role arrives on the user record (`role: "User"` for a normal account) and on
every chat message (`role: "USER"`), so the client can render badges without a
second lookup.

## Mod panel

Entered from the user menu ("Mod Panel", "Open the mod panel"). Sections in the
client:

| Area | Endpoints |
|---|---|
| Users | `/api/v1/mod/users/{id}`, `…/users/{id}/sanctions`, `…/users/{id}/moderation-logs` |
| Reports | `/api/v1/mod/reports?status=`, `/api/v1/mod/reports/{id}` |
| Episode reports | `/api/v1/mod/episode-reports?status=`, `/…/{id}` |
| Global feeds | `/api/v1/mod/global/{anime-comments,community-comments,posts}?page=` |
| Purges | `/api/v1/mod/purges/{id}`, `POST /api/v1/mod/content/restore` |
| Comments | `DELETE /api/v1/mod/comments/{id}` |
| Chat | `/api/v1/mod/chat/{overview,state,log,history,lift,strikes,restore,evidence,users}`, `POST /api/v1/chat/ipunban` |
| Automod | `/api/v1/mod/automod/scan?hours=`, `POST /api/v1/mod/automod/scan/act`, `/api/v1/mod/moderation/rules` (+`/test`, `/recensor`) |
| Risk | `/api/v1/mod/risk/shadow?limit=200` |
| Guidelines | `/api/v1/mod/guidelines`, `…/versions`, `…/version?version_id=`, `POST …/revert` |
| Anime | `/api/v1/mod/anime/{id}` |
| Settings | `/api/v1/mod/settings` |
| Radio | `/api/v1/mod/radio/skips?offset=` |
| Support | `/api/v1/mod/support/tickets?status=`, `/…/{id}`, legacy `/api/v1/support/admin/tickets/{id}` |

## Strikes and timeouts

The chat automod escalates on strikes: the UI prints

```
${strikes} strikes = 1 h
${strikesDay} strikes = 24 h
```

so one strike is a one-hour timeout and the day-accumulated strikes reach 24
hours. Actions available to a moderator: warn, time out, ban, unban, lift a
timeout ("Ban lifted", "Mute lifted"), clear strikes ("Clear strikes",
"No strikes on record."), delete a message ("Could not delete"), and restore one
("Restore", `POST /api/v1/mod/content/restore`).

## AI AutoMod

- Toggle: "Toggle AI AutoMod" → "AI AutoMod enabled" / "AI AutoMod paused".
- Warn-only mode: "AutoMod now only warns", "AutoMod timeouts on/off".
- Scan is asynchronous: `POST /api/v1/mod/automod/scan?hours=N` queues a sweep of
  the last N hours, `POST /api/v1/mod/automod/scan/act` applies its verdicts.
- The user-facing copy when it fires: "Automod timed you out from chat",
  "Timed out by the Automod", "The automod removes messages that break these and
  warns you in the chat."
- Rules are a list with regex support (`Remove the ${name} rule`, `is_regex`),
  testable before saving (`/test`) and re-appliable to history (`/recensor`).
- One documented detection: "Using lookalike letters or invisible characters to
  sneak content past moderation" — homoglyph/zero-width detection.

## Risk gate

- `GET /api/v1/mod/risk/shadow?limit=200` lists shadow-flagged accounts.
- Toggles: "Toggle the risk gate", "Risk gate on: high-risk accounts no longer
  count", "Risk gate off: high-risk accounts are only logged".
- Per-account: "Account flagged as high risk", "Risk override cleared",
  "Bot risk" score, "Account trusted".
- Consequence for product logic: votes and likes from accounts newer than three
  days or with no watch history pay no Selenite and do not count — the risk gate
  is why the guide can promise that.

## Purges

Destructive actions need a reason ("Please provide a reason for the moderation
action.", "Give a reason for the purge.") and come in scoped and bulk forms:
"Purge Comments", "Purge All Comments", "<!> Purge selected", "<!> Purge all",
with a restore path afterwards (`/api/v1/mod/content/restore`).

## Guidelines versioning

Community rules are content, not code: `/api/v1/guidelines` serves the published
text (`{content: null}` when nothing is set), `/api/v1/mod/guidelines/versions`
lists history, and `POST /api/v1/mod/guidelines/revert` rolls back to a version.
The public `/guidelines` page renders whatever is current.

## Support tickets

Members open tickets at `/support` ("How can we help you?", "What is this
regarding?", "Message sent successfully!") and staff answer from the mod tree.
`/api/v1/contact` is the anonymous variant used by the footer link.
