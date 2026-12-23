# Global chat: reanime vs ours (1366x679)

Source images: `/workspace/project/reference/global-chat-reanime.png`,
`global-chat-ours.png`.

| Element | reanime | ours | verdict |
|---|---|---|---|
| Dock top edge | y≈400, header row y≈424 | y≈410, header y≈424 | ~10 px taller dock |
| Header | `GLOBAL 137,078 here` | `GLOBAL 4 here` | same shape (count differs: real data) |
| Header icons | shield, expand, ✕ | shield, expand, ✕ | match |
| Message row | avatar 40 px, bold name, time `21:31` inline, then reply chip `↳ ↰ Marjo ⁝ ↔ Chat (dms u)`, then text | avatar 40 px, bold name, time inline, then text | **no reply chip** in ours |
| Input | pill, placeholder `Sign in to chat`, `?` left, round ↑ right | same | match |
| ON AIR card | 250 px tall, fits fully; Tune In + LIVE visible at y≈632 | panel runs past the viewport bottom — **Tune In clipped** | **broken** |
| Title block | art 60 px, `Sea Lion` bold, `Yuno Miles` ×2 lines | art, `Song Yet To Be Sung`, `Perry Farrell` ×2 | same layout, real track differs |
| Stars | own row under title (★★★★☆) | right of the title | **wrong row** |
| Progress | bar at y≈535, `1:39` left / `1:59` right under it, `for Sukuna` link centred | bar lower, `3:48 / 4:00`, no `for <user>` | **missing attributions** |
| Footer | `Tune In` button + `LIVE` chip | `AutoDJ` chip replaces LIVE, Tune In clipped | **wrong chip** |

## What has to change

1. Panel must fit the dock: constrain the radio card and the dock to the viewport
   so the footer row (`Tune In`, `LIVE`) is never cut off.
2. Move the star row to its own line under the title, above the progress bar.
3. Render the times row as `elapsed … for <listener>` centred, with `duration`
   right, matching the reference.
4. Replace the `AutoDJ` chip with the reference `LIVE` badge.
5. Add the reply chip line (`↳ ↰ <parent author> ⁝ ↔ Chat (dms u)`) to messages
   that are replies — ours renders none because it has no reply data.
