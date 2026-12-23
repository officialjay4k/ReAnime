# ug000025 — the bell, verified against alerts it was never given

The queue item was "notification unread count + social alerts". The old probe read a
row that happened to exist and then stopped at a dialog that never opened, because
the panel opened on Community while every unread notice was filed under System. That
made two separate defects look like one:

1. The menu always opened on Community, even when the only unread rows were system
   ones, so the badge said `3` above an empty list and the row selector timed out.
2. The probe depended on whatever rows production happened to hold, so it could not
   prove that a _social_ action produces an alert at all.

Both are fixed. The probe now makes its own alerts and puts production back.

## What the probe does

`scripts/audit-notifications-ug25.mjs <baseUrl> <username> <password>`

1. Signs the probe account in and records its unread count.
2. Creates a post, signs up a peer account on our own domain (`<stamp>@4kun.top` —
   the signup guard rejects the reserved `*.test` addresses), has the peer like the
   post and comment on it, and replies to that comment from the probe.
3. Checks the two directions: the probe got `New like` + `New comment` with an actor,
   the peer got `New reply`.
4. Drives the browser: badge = server count, menu opens on the folder that holds the
   unread rows, rows carry unread dots, opening one row clears exactly one, the
   badge follows, the list re-reads on open, Escape closes and returns focus, and the
   bell does not stack under the account menu.
5. Deletes the notifications it created, deletes the post, and asserts the unread
   count is back to the value it recorded at the start.

## Result

| Check                                                 | Result                                       |
| ----------------------------------------------------- | -------------------------------------------- |
| probe signs in                                        | PASS                                         |
| count reports a scalar unread number                  | PASS `{"count":0,...}`                       |
| probe post created                                    | PASS                                         |
| peer signs up / signs in                              | PASS `status=200`                            |
| peer likes the post / comments                        | PASS                                         |
| probe replies to the peer comment                     | PASS                                         |
| a like and a comment reach this member as alerts      | PASS `New comment,New like` both `community` |
| each social alert names the actor                     | PASS 2/2                                     |
| the reply alerts the commenter                        | PASS `ug25local replied to your comment`     |
| the unread count moved by the alerts it received      | PASS `0 → 2` (community 2)                   |
| badge shows the unread count                          | PASS `badge=2 api=2`                         |
| menu rows carry unread dots                           | PASS `2 dots`                                |
| the menu opens on the folder that has the unread rows | PASS `tab=Community`                         |
| opening one row reads only that row                   | PASS `2 → 1`                                 |
| unread rows match the count                           | PASS `rows=1 count=1`                        |
| badge follows the store after the read                | PASS `badge=1 api=1`                         |
| menu re-reads on open                                 | PASS `dots now 1`                            |
| Escape closes the bell                                | PASS                                         |
| focus returns to the bell button                      | PASS `1 unread Notifications alt+T`          |
| bell panel does not stack with the account menu       | PASS                                         |
| probe post removed                                    | PASS                                         |
| the probe left production exactly as it found it      | PASS `count 0 → 0`                           |

24/24 on the local worker.

## The fix behind the empty list

`src/lib/notifications.ts` now owns the folder rules and `NotificationsMenu.svelte`
uses them:

```ts
export function openingFolder(rows: Row[], current: Folder, order: readonly Folder[]): Folder {
	if (hasUnread(rows, current)) return current;
	const busy = order.find((folder) => hasUnread(rows, folder));
	if (busy) return busy;
	return rowsIn(rows, current).length
		? current
		: (order.find((f) => rowsIn(rows, f).length) ?? current);
}
```

A friend request is filed under System (`folderOf`), which is how the panel already
grouped it. `tests/notification-folders.test.ts` covers the seven cases: current
folder has unread, another folder has unread, nothing unread but a folder has rows,
an empty inbox keeps the default, and ties prefer Community.

The panel does not force the member's choice away afterwards: the folder only moves
when the current tab has nothing unread to show.

## Still open

- The header badge polls every 60 s and on window focus (`src/routes/+layout.svelte`).
  A notice that arrives while the tab is open appears at the next poll; the reference
  capture does not show a socket, so no push channel was added.

## 2026-12-23 — re-run on the built artifact

`audit-notifications-ug25.mjs` **24/24** on the `ADAPTER=node` artifact with a scratch
store. It builds every row it measures: a peer signs up, likes and comments on the
probe's post, the probe replies, and the badge is read against the API at each step
(`badge=4 api=4` → open one row → `3`/`3` → reopen → two dots left). The bell opens on
the folder holding the unread rows (`tab=Community`), Escape closes it and returns focus
to the button (`focus=3 unread Notifications alt+T`), and it never stacks with the
account menu (`opened=1 afterUserMenu=0`). Production rows are counted before and after
(`count 1 → 1`).
