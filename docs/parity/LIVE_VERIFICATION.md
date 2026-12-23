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

| Snow switch off → on → off | `dark` → `dark xmas xmas-arrive`, 4 flakes → 0 flakes | same | same | ug000008 |
| Christmas popover | — | — | opens with `Snowfall Full` and `Switch the look off` | ug000008 |
| Auth dialog from a settings lock | `Welcome back`, tabs `Sign In`/`Create Account`, 6 inputs, `Forgot Password?`, Escape closes | same | same | ug000004/010/011 |
| New chat message pulses (`is-flash`) | applies, `c-87anbi-gc-flash 1.4s` | same rule | same rule | ug000019 |

## Late fix — snow class timing (`c49954f`)

The flakes mount the instant `enabled` flips, but the `xmas` root class was only
added at the swap timer, so the first frames after switching on showed snow over
the plain theme (`{"html":"dark","falls":4}`). `setEnabled` now calls `apply()`
before the freeze choreography, and the live probe reads
`{"html":"dark xmas xmas-swap","falls":4}` — class and flakes together.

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
- **ug000019** — **done, by reading the reference stylesheet instead of its DOM.**
  `/watch2gether` links 14 CSS files; `0.D4djxAG8.css` carries
  `.gc-msg.is-flash::after{...animation:c-87anbi-gc-flash 1.4s ease-out both}`
  with keyframes `0%{opacity:0}18%{opacity:.22}to{opacity:0}`. The rule was
  already vendored here; only the trigger was missing. `ChatDock` now stamps it
  on rows that arrive between polls (`src/lib/chat-flash.ts`) for 1.5 s. Live at
  `8342d71`: a stubbed poll delta produced `flashed: 1` with computed
  `animation: c-87anbi-gc-flash 1.4s` on the new row.

## Link and lock checks added at `60a2700`

| Check | 390 | 1440 | Script | Ticket |
|---|---|---|---|---|
| Settings: scopes blurred / controls locked | 4 / 11 of 73 | 4 / 11 of 73 | `scripts/qa-settings-ug18.mjs` | ug000018 |
| Settings pane itself blurred or inert | no | no | same | ug000018 |
| Rail spy follows the scrolling container | window, 5906 px | column, 4062 px | same | ug000018 |
| Leaderboard row body opens the comment | `#comment-…` | `#comment-…` | `scripts/qa-leaderboard-ug28.mjs` | ug000028 |
| Leaderboard row name opens the profile | `/@qaLead2` | `/@qaLead2` | same | ug000028 |
| Next title fetches its own cast | — | yes | `scripts/qa-anime-cast-ug32.mjs` | ug000032 |

The leaderboard's mobile layout is a one-panel carousel, so the comment panel has to be
advanced to before the row exists to hit-test; the settings rail below 1024 is driven by
the window rather than the column, and both are asserted rather than assumed.
