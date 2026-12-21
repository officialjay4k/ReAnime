# Public profile — signed-in extraction

Captured 2026-12-21 against `https://reanime.cz/@itzjay4kTV` with the owner-provided
throwaway account. Credentials are not recorded here, in the screenshots, or in any
capture file; the login request body was never saved.

## How the session was obtained

The header's `Sign In` control is a `<button class="header-cta">`, not a link, and
`/login`, `/signin`, `/auth/login` and friends all 404. The sign-in forms that exist in
the DOM are all inside `[inert]` containers until the modal is opened, which is why a
first pass reported "no inputs" and "element is inert".

The API behind that button is reachable directly:

```
POST /api/v1/auth/login
{"identifier": "<email>", "password": "<password>"}
→ 200 {"message":"Logged in successfully","role":"User","session_id":"…","token":"project_r_…","user_id":"…"}
```

The response token is also set as the `project_r_token` cookie (`HttpOnly`). Adding that
cookie to a browser context reproduces the signed-in page, which is what every capture
below used.

## Page structure (1440)

```
main
└ .pf / .min-h-screen bg-[#070707]
  ├ banner  h-52 / sm:h-64 / md:h-80 / lg:h-96
  │  ├ cover-canvas: top hairline gradient, two blurred radial fields
  │  │  (primary at top-left, indigo→violet at top-right), bottom ellipse,
  │  │  cover-micro-grid, cover-vignette
  │  └ banner-glass-top / banner-glass-bottom
  └ .mx-auto max-w-7xl -mt-12 sm:-mt-14 lg:-mt-24 px-4 sm:px-6 md:px-8
     ├ head: avatar + identity (left), stats (right)
     │  ├ avatar  h-24 w-24 / sm:h-28 / lg:h-36, rounded-full, border-4 #070707
     │  ├ crest   hexagon svg 36×42, silver gradient, cyan stroke, LV + number
     │  ├ h1      text-2xl sm:text-3xl font-extrabold tracking-tight (-0.75px at 30px)
     │  ├ handle  @itzjay4kTV, muted
     │  ├ facts   Joined <date> · <n> friends, 14px icons
     │  └ xp      LEVEL 23 (uppercase 10px), 109,500 / 112,200 XP right-aligned,
     │            progress bar, "XP details and daily limits" underneath
     └ watchlist
        ├ header: bookmark icon + "Watchlist" left, "<n> anime" right
        ├ tabs: All / Watching / Rewatching / Planning / Completed / Paused / Dropped,
        │        px-3 py-1.5 text-xs font-medium rounded-md gap-1.5 (6px 12px, 5.76px,
        │        12px/500, 6px gap); active bg primary + black text, idle #141414 + gray
        └ grid: 2 / 3 / 4 / 5 / 6 columns, cards lift -4px on hover (200ms)
```

## Interactions, clicked one at a time

| Element | Result |
|---|---|
| Level crest | Opens the **Profile Stats** modal (see below) |
| Profile options (ⓘ) | Opens the small profile menu |
| "View activity" | `/@itzjay4kTV/activity` |
| "XP details and daily limits" | `/xp` |
| Watchlist tabs | Filter in place, no navigation |
| Anime card | `/anime/<id>` |
| Rail items | Search, Random, Schedule, Community, News, Watch2gether, Leaderboard, Requests, Guides, Support, Settings (`/profile/preferences`), Status (external) |

## Profile Stats modal

`div.dialog-backdrop` (fixed, z-10010, click to close) → `div.tilt-wrap` (max 360px,
tilt on pointer) → `div.flip-card` → `div.dialog-panel.card-face` (p-8):

- header: green skew bar + `PROFILE STATS` (text-xs, tracking .2em), right a beveled tag
  `LVL 23` (primary background, black text)
- `USR_ID // @ITZJAY4KTV` in 9px mono, tracking widest
- 1px divider with a 34px skew accent at the left and an 8px segment at 36px
- five-axis radar: GRIND (top), SUPPORT (right), BINGE (bottom-right), STREAK
  (bottom-left), YAPPER (left); each axis carries a `▾ n` chip
- footer: wordmark left, `DATA_LINK: SECURE` / `SYS.REPORT` right
- three 44px tool buttons float to the right of the panel: download, share, close
- decorative `lobby-arc` and `lobby-dots` textures in the corners

## Christmas mode

The Christmas toggle (`.xt`, `aria-pressed`) freezes the page and covers the viewport
with a winter scene — frost fronds, a large snowflake, `MERRY CHRISTMAS` lettering and
falling snow — over the frozen page content. Screenshot: `profile-xmas-1440.png`.
Our build has the falling snow but not the frozen winter card; that gap is recorded in
`docs/parity/PROFILE.md`.
