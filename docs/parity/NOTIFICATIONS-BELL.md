# Notification bell (ug000025)

The bell in the header: a scalar badge count, one row at a time marked read,
"mark all read", Escape to close, focus handed back to the button.

## Behaviour that shipped

| Behaviour | Where |
| --- | --- |
| unread count comes from one scalar | `GET /api/v1/notifications/count` → `{ count, anime, community, friends, system, total }` |
| header badge follows the store, not a second fetch | `InboxState` in `src/lib/stores/app.svelte.ts`, read in `src/routes/+layout.svelte` |
| opening the menu re-reads the list | `NotificationsMenu.svelte` calls `inbox.load()` on every open |
| clicking one row reads only that row | `POST /api/v1/notifications/:id/read` (handler accepts `slug ?? id`) via `inbox.markRead` |
| "mark all read" | `POST /api/v1/notifications/read`-style bulk path via `inbox.markAllRead` |
| `/notifications` page uses the same store | `src/routes/notifications/+page.svelte` |
| Escape closes the open header popover and returns focus | `Header.svelte`, guarded by `!popover.current` so a second Escape is a no-op |
| the bell panel never stacks with the account menu | same registry in `Header.svelte` |

## Measurements on the live worker

`node scripts/audit-notifications-ug25.mjs https://ch.4kun.top …` → **11/11**

```
PASS  probe signs in  status=200
PASS  count reports a scalar unread number  {"success":true,"count":5,"anime":0,"community":2,"friends":0,"system":3,"total":5}
PASS  badge shows the unread count  badge=5 api=5
PASS  menu rows carry unread dots  2 dots
PASS  opening one row reads only that row  before=5 after=4
PASS  unread rows match the count  rows=4 count=4
PASS  badge follows the store after the read  badge=4 api=4
PASS  menu re-reads on open  dots now 1
PASS  Escape closes the bell  0 bell panels
PASS  focus returns to the bell button
PASS  bell panel does not stack with the account menu  opened=1 afterUserMenu=0
```

Run at `f61e549` (live build reported by `/api/v1/health`). The earlier failure
that motivated the Header Escape fix was: clicking the bell left the panel open
after Escape because the handler only knew the account menu.

Note: the probe marks one real notification read per run (5 → 4 across two
runs). It is a destructive probe by nature — do not run it in a loop against
production; the counts in the report above are one real account's inbox.

Shots: `ug25-menu-desktop.png`, `ug25-menu-after-read.png`.
