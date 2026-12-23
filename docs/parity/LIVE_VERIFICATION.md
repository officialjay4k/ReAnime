# Live verification — ch.4kun.top @ 278c2d7

Every row was produced by Playwright (Chromium, fresh context per width) against
the deployed alias, not localhost. Screenshots sit next to this file as
`live-<area>-<width>.png`.

| Area | 390 | 768 | 1440 | Tickets |
|---|---|---|---|---|
| Hero lead | `9F7da…HE.png` (ONE PIECE) | same | same | ug000005, deterministic lead |
| Hero drag cursor | `grab` | `grab` | `grab` | ug000005 |
| Placeholder notice in body text | absent | absent | absent | "Testing notice" removal |
| Global chat opens from the bottom bar | yes, frame 377 px | yes, 460 px | yes, 529 px | ug000006 |
| Chat messages rendered | 1 | 1 | 1 | ug000006 |
| Settings lock cards / blurred sections | 4 / 4 | 4 / 4 | 4 / 4 | ug000018 |
| Lock button ≥ 44 px | yes | yes | yes | ug000018 (fixed in `278c2d7`) |
| `/user/J5rdyn` shows the real profile | yes | yes | yes | ug000003 (route added in `6f351da`) |
| 3D/flip constructs on the profile | 0 | 0 | 0 | ug000003 — the reference has 0 at 1440 and 390 too, hovering included |
| Console errors | none | none | none | — |

## How each ticket was closed

- **ug000005** — drag advances exactly one slide, swallow-click after a drag,
  `grab`/`grabbing`, no transform on the art layers. Clearart logos resolve after
  normalising the map keys (`03de306`), 9 `clearart-shadow` images on `/home`.
- **ug000003** — `/user/:username` and `/@:username` share
  `src/lib/components/ProfilePage.svelte` and one loader; the reference's own
  profile carries no 3D or flip state at either width, so parity is "both flat".
- **ug000006, ug000008, ug000018, auth** — verified as built; the snow layer
  mounts `.xs xs-showers xs-deep` with three tilted sheets after the header
  Christmas button sets `html="dark xmas"`, and the auth dialog opens from a
  settings lock with both tabs, six inputs and `Forgot Password?`.
- **ug000019** — UNKNOWN. Seven approaches (guest class scans on both sites,
  `/login`, button role, `?auth=login`, JS click, markup sweep) never reach a
  signed-in reference room; the flash only exists inside one.
