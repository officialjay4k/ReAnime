# ug000017 — the comment thread, checked against the live build

Everything below was read off `https://ch.4kun.top` on 2026-12-16, not from a local
render, because the interesting failures only show up once a real pointer is on the
page. The probe is `scripts/audit-comments-ug17.mjs`; it builds its own four-deep
thread, deletes the root so the placeholder is exercised, and removes the post at
the end.

```
node scripts/audit-comments-ug17.mjs https://ch.4kun.top <email> <password>
```

Latest run: **15/15**.

| Check                                    | Result                                                               |
| ---------------------------------------- | -------------------------------------------------------------------- |
| replies step in from their parent        | `x = 167 → 207 → 247`                                                |
| indentation stops after two levels       | depth 2 and 3 both at `x = 247`                                      |
| every point in the More menu is the menu | 9/9 probe points resolve inside `[role=menu]`                        |
| panel reaches its trigger                | gap `-6px`, i.e. the panel overlaps rather than leaving a dead strip |
| header menu closes the comment menu      | comment panels `0`, header `aria-expanded=true`                      |
| comment menu closes the header menu      | comment panels `1`, header `aria-expanded=false`                     |
| outside click closes it                  | panels `0`                                                           |
| the vote direction survives a reload     | likes → dislikes, `aria-pressed` still true after reload             |
| the deleted row stays as a placeholder   | row reads `deleted 7s ago deleted comment`                           |
| its answers are still there              | child and grandchild both drawn                                      |
| a placeholder offers no vote             | 0 like buttons in the placeholder's own bar                          |

Screenshots: `ug17-tree-desktop.png` (1440) and `ug17-tree-mobile.png` (390), both with
a tombstoned root and live replies underneath.

## What the live run caught that a unit test could not

Four things were wrong in the shipped code and only appeared with a real browser
against the deployed worker:

1. **A comment written through the post slug was stored where nobody read it.**
   `POST /anime/comment` kept `targetId` verbatim while `GET /community/posts/:slug/comments`
   resolved the slug to the post id first, so the write succeeded and the thread
   showed `0 comments`. The write now resolves the slug to the post id, and
   `tests/comment-tombstones.test.ts` pins it.
2. **Deep replies kept drifting right.** The cap branch still applied `ml-1`, so the
   third level moved 4px further than the second. It is `ml-0` now, and the
   vertical connector stops at depth 2, where the rows become flush.
3. **An open More menu was painted under its own replies.** The panel lives in the
   row's action bar, which sits at `z-10`; the replies block is a later sibling, so
   the menu's `z-50` was trapped inside a lower stacking context and the child rows
   swallowed the clicks. The row now raises to `z-30` while its menu is open.
4. **The header account menu closed the instant it opened.** The close-on-navigation
   effect read `popover.current`, which made every registry change a dependency, so
   it ran its `popover.close()` on the very click that opened the menu. It now
   watches the pathname alone.

## Left open

- The gamification bubble (`gc-root` in the bottom-left) overlaps page content at
  390px. It intercepts pointer events on anything behind it, which the probe had to
  work around for the delete menu. That belongs to the XP/level work, not here.
- The live database still carries accounts made by earlier audits (`qa_audit_*`,
  `qamxz*`) and the probe account `demofah2`. They are not seeded content, but they
  are not one of the two real users either; removing them is a separate cleanup.

## 2026-12-23 — re-run on the built artifact, 28/28

The production site holds no comments at all (`GET /api/v1/community/posts` answers
`total: 0`), and it must keep exactly two accounts, so a probe cannot be run there
without either inventing a third member or writing rows into the only store that
matters. The proof therefore runs against the **built server artifact** — the same
`vite build` output the Worker is made of — on its own throwaway store:

```
ADAPTER=node npx vite build
rm -rf /tmp/ug17-node
HUMAN_CHECK=off REANIME_DATA_DIR=/tmp/ug17-node PORT=12006 node build &
curl -X POST localhost:12006/api/v1/auth/signup -H 'content-type: application/json' \
  -d '{"email":"ug17.art2@gmail.com","username":"ug17art2","password":"ug17-art-pass"}'
node scripts/audit-comments-ug17.mjs http://127.0.0.1:12006 ug17.art2@gmail.com ug17-art-pass
```

`HUMAN_CHECK=off` and a scratch `REANIME_DATA_DIR` are what make this safe: no
Postgres is reachable from that process, so every row the probe writes dies with
`/tmp`. The peer account the cross-member checks need is only created when the base
URL is loopback; pointed at the real site the probe prints `SKIP` instead.

| Check                                                       | Result                                             |
| ----------------------------------------------------------- | -------------------------------------------------- |
| replies step in from their parent                           | `x = 167 → 207 → 247`                              |
| indentation stops after two levels                          | depth 2 and 3 both at `x = 247`                    |
| every point in the More menu is the menu                    | 9/9                                                |
| panel reaches its trigger                                   | gap `-6px`                                         |
| a pointer path from trigger to item never loses the menu    | 12 steps                                           |
| a second press on the same direction clears it              | `aria-pressed=false`, `likes=0`                    |
| liking then disliking leaves exactly one vote               | `likes=0 dislikes=1`                               |
| both vote shapes move the same row                          | legacy `200/1/true`, newer `200/0→1/true`          |
| the vote direction survives a reload                        | `before=true after=true like=false`                |
| a second press takes the vote back                          | `dirs=false/false likes=0 dislikes=0`              |
| the deleted row stays as a placeholder                      | `deleted 8s ago deleted comment`                   |
| its answers are still there                                 | child `1`, grandchild `1`                          |
| a placeholder offers no vote                                | 0 like buttons in its own bar                      |
| a deleted answer keeps its own answers                      | tombstone with depth-3 row intact                  |
| header menu closes the comment menu                         | comment `0`, header `true`                         |
| comment menu closes the header menu                         | comment `1`, header `false`                        |
| the bell closes an open comment menu                        | bell `true`                                        |
| a member answered the probe row                             | three ids returned                                 |
| a peer answer survives the author deleting the row above it | body still rendered                                |
| moderating another member's row keeps the answer beneath it | `delete=200`, both tombstones, depth-3 body intact |
| the probe left production's rows exactly as it found them   | `posts 0→0 comments 0→0`                           |

Two facts about the reference confirmed while writing the cross-member checks:

- **The row menu is not the moderator's tool.** The reference shows Edit/Delete on
  your own comment and Report on anyone else's; moderation goes through the console
  (`DELETE /api/v1/mod/comments/{id}`). Ours matches, so the moderation path is
  driven through our API and only its _render_ is asserted.
- **A tombstone keeps the row, not the text.** Deleting a row that has answers
  blanks the body, drops its votes and leaves `deleted_at`; a row with no answers is
  spliced out entirely. The screenshot `ug17-tree-desktop.png` shows two consecutive
  tombstones with `answer two` and `answer three` still hanging below them.
