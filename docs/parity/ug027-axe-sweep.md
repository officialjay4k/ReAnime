# axe sweep: what closed, what stays open on purpose (ug000027)

`AUDIT_BASE=http://127.0.0.1:12001 node scripts/axe-audit.mjs` over twenty routes
at desktop width, signed out. Before this pass: 0 critical, 3 serious rules spread
over most pages. After: 0 critical, 2 serious rules on two routes.

## Closed

| Rule                                                     | Cause                                                                                                                                                                                                              | Fix                                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `link-name` — one node per page, 20 pages                | The header draws two logo links for two themes. The Christmas one wraps a `<picture>` that is `display:none` outside December, so its link had no accessible name: alt text inside a hidden picture names nothing. | `aria-label="Re:ANIME"` on both logo links, the way the sidebar items are already named. The hidden picture keeps `alt="" aria-hidden="true"`. |
| `aria-hidden-focus` — `/profile`, `/profile/preferences` | The Account section is `aria-hidden` while signed out but stayed focusable: the visitor could tab into a form nobody can see.                                                                                      | `inert={!signedIn}` beside `aria-hidden={!signedIn}`, matching the three sibling sections that already did this.                               |

## Open, and why

| Rule                      | Where                                                                                 | Decision                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `target-size` — 10 nodes  | `/watch`, the ten rating-zone halves on the star strip                                | The zones are the reference's own geometry: two halves per star, sized by the `ar-*` rules extracted from its bundle. Growing them to 24 px moves the click boundary away from where the reference puts it, which trades a measured parity win for an audit-green. The page has a keyboard path (the star strip is a `role="group"` of buttons with labels), so the loss is for pointer precision only. Left as the reference has it. |
| `color-contrast` — 1 node | `/schedule`, the "Delayed" word in the mobile status line, `#6f7683` on the card wash | Same reasoning: the colour comes from `.status-mobile` in the schedule stylesheet as extracted. Delayed rows also carry a red strikethrough title, a red time and a DELAYED stamp, so the status is not carried by that word alone. Recorded rather than silently fixed, because a lone colour tweak is the kind of drift a future diff would flag as ours.                                                                           |

Both open rules are re-measurable in one command; if the owner wants them closed,
the change is a size bump on `.ar-zone` and one colour on `.status-mobile`, and the
parity screenshots in `docs/parity/` will show exactly what moved.
