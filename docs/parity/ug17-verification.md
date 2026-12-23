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

| Check | Result |
| --- | --- |
| replies step in from their parent | `x = 167 → 207 → 247` |
| indentation stops after two levels | depth 2 and 3 both at `x = 247` |
| every point in the More menu is the menu | 9/9 probe points resolve inside `[role=menu]` |
| panel reaches its trigger | gap `-6px`, i.e. the panel overlaps rather than leaving a dead strip |
| header menu closes the comment menu | comment panels `0`, header `aria-expanded=true` |
| comment menu closes the header menu | comment panels `1`, header `aria-expanded=false` |
| outside click closes it | panels `0` |
| the vote direction survives a reload | likes → dislikes, `aria-pressed` still true after reload |
| the deleted row stays as a placeholder | row reads `deleted 7s ago deleted comment` |
| its answers are still there | child and grandchild both drawn |
| a placeholder offers no vote | 0 like buttons in the placeholder's own bar |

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
