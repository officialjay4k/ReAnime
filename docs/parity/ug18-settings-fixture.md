# ug000018 — the lock, scoped to the four groups (fixture evidence)

Measured against the reference's own stylesheet and DOM on 2026-12-23, then
re-measured here in the local fixture harness (`scripts/fixture-harness`, no
database).

## What the reference actually does

`/profile/<name>` as a guest: `.settings-main` is the scroll container
(5173 px of content in a 936 px column, `overflow: auto`, the document itself
does not scroll). Three sections carry a `login-overlay-wrap` plus a
`.section-inner.blur-content`, and its rule is:

```
.blur-content { opacity: .4; pointer-events: none; user-select: none }
.blur-content button { background:#00000080!important; border-color:#ffffff0d!important; color:#ffffff4d!important }
```

No blur, despite the name. Its section tabs (`nav.mobile-tabs`) measure
`filter: none`, `pointer-events: auto` — the pane is never dimmed.

## What was wrong here

Two rules blurred things the reference leaves alone:

- `.blur-content` was `opacity: .6; filter: blur(2px)`.
- `.settings-main.is-locked > *:not(.settings-lock):not(.settings-section)` put
  `filter: blur(3px); pointer-events: none` on every other child of the pane,
  which caught the Account/Preferences/Sync/Security tab bar. A guest saw a
  soft, dead tab bar above readable sections.

## After the change (fixture harness, 1440)

| Measure | Value |
|---|---|
| `.pref-item` rows | 20 |
| Locked rows | 8 |
| Scopes | `comments` 1, `notifications` 4, `privacy` 2, `tracking` 1 |
| Locked opacity | `0.4` (single value) |
| Locked filter | `none` (single value) |
| Tab bar | `filter: none`, `pointer-events: auto` |

The lock still marks each node `inert` and `aria-disabled="true"` so a
keyboard or screen-reader user cannot change a value that would not save;
that is invisible and is the only deliberate addition over the reference,
which relies on `pointer-events` alone.

Screenshots: `docs/parity/ug18-settings-1440.png`, `docs/parity/ug18-settings-390.png`.

## Rail spy

Unchanged and re-checked on the live build before the freeze: exactly one
`.sidebar-nav-item` and one `.mobile-tab` carry `active`, they follow the
column's own `scrollTop` (Account → Preferences → Security at 0 / 900 / 3600)
and the URL is rewritten to `/profile/preferences` and `/profile/security`.
The fixture page does not scroll (the harness body is a single grid cell), so
the spy cannot be exercised there; the harness confirms the sections and the
listener target exist.
