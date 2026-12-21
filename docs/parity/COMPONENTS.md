# Component parity: profile, leaderboard, notifications, carousel, header, random, W2G, focus ring, Christmas

Checked against the live reference on 2026-12-21 at 1440 px, logged out, by comparing the
rendered DOM of each route rather than by eye.

## Random

`/random` is a redirect to a random title on both sites (`/anime/hinamatsuri-43jyhv` there,
`/anime/call-of-the-night-6yx26u` here). Same mechanic, different draw — nothing to fix.

## Leaderboard

Both render `HALL OF FAME` with `Top Comments` and `Top Anime`. The reference fills 30
images where we fill 5 because its ranked rows carry decorated avatars
(`static.anicdn.cc/avatar-decorations/…`) and it has thousands of commenters. We have two
real accounts and no seeded data, so the rows are simply shorter. The layout, the section
order and the `This Week` range control match.

## Notifications

Identical, including the signed-out state: `Notifications`, `Sign in Required`, "Log in to
your account to see your latest updates and activity alerts."

## Watch2Gether

Same shell (`Watch2Gether`, `Open rooms`). The reference lists 16 avatars and 21 links
because its rooms are live; ours has no parties and says `No parties right now`. That is a
data difference, not a layout one — seeding rooms is against the project rules.

## Header

Same furniture in the same order: search box with `⌘ S`, `EN JP` title-language toggle,
`Try it`, `Sign In`, then `Less` / `Hide sidebar`. No `<header>` element on either site.

## Focus ring

The reference answers keyboard Tab with `outline-style: none` on every stop: it is
unusable without a mouse. We draw `2px solid var(--primary)` at `2px` offset. That is a
deliberate accessibility improvement (WCAG 2.4.7) and stays.

## Christmas

The reference ships three pieces: `XmasSnow` (three parallax snow tiles), `XmasSwitchOverlay`
(ice flash, crystal, shatter) and the frost theme. We already had the theme, the toggle, the
frost logo and the switch overlay. The snow was the missing piece:

- `static/xmas/snow-{far,mid,near}.webp` — copied from the reference (1.7/2.8/4.9 KB).
- `XmasSnow.svelte` now reproduces the reference's DOM exactly:
  `div.xs.xs-showers.xs-deep(.xs-thin)` → `.xs-veil` → three `.xs-tilt` layers, with
  `.xs-flurry` inside the middle one, and `--xs-peak` / `--xs-len` set from the amount.
- Behaviour matches too: one 10.5 s shower when the theme arrives (not an endless loop),
  `xs-on` dropped afterwards so the overlay is `display: none`, `prefers-reduced-motion`
  hides it, and the watch page keeps the theme without the flurry.

Verified locally: class string `xs c-1lu0cs7 xs-showers xs-deep xs-on`, computed opacity
`0.86`, `background-image: url(/xmas/snow-far.webp)`, and after 10.5 s the `xs-on` class is
gone and `display` is `none` — the same states the reference passes through.

## Landing languages

The reference answers `/en`, `/it` and `/si` with the landing page (200, English content,
`/xx/` → 308 `/xx`) and keeps a `display:none` row of `en it si` links in the hero. We now
do the same: three routes render the landing component and the hidden row sits after
`Explore the Catalog`.

## Home carousel

There is no carousel to copy. `/home` on both sites opens with the same `h1` ("Watch the
latest anime episodes free on Re:ANIME") and the same section order — `Latest Episodes`,
then `New on Site` — laid out as grids: zero horizontal scrollers and zero indicator dots on
either page. The rows differ only in which titles are newest at the moment of the capture.

## Profile

`/@HEALER` there against `/@J5rdyn` here:

|               | reference                       | ours                              |
| ------------- | ------------------------------- | --------------------------------- |
| heading       | `ADORABLE HEALER`, 30 px / 800  | display name, 30 px / 800         |
| level chip    | `LV 80` beside the name         | `LV n` beside the name (`.pf-lv`) |
| first section | `Watchlist`                     | `Watchlist`                       |
| account nav   | `EN / JP` title-language toggle | the same toggle                   |

The reference's heading is simply the display name it stores (no `text-transform`); ours
falls back to the username when an account has no display name, which is why the local
capture reads `J5rdyn`. Both accounts here are real and neither has filled a display name,
so nothing needs changing — and nothing will be seeded to make it look busier.

## Public profile — three surfaces (measured 2026-12-16, logged in as the throwaway account)

Source of truth: `ref-profile-1440.png`, `ref-profile-public-1440.png`, `ref-activity-1440.png`,
`ref-stats-card-1440.png` next to `ours-*` captures.

1. **Main profile** (`/@name`)
   - Level crest is a *button*: `aria-label="LV 23, view player stats"`, `title="Level 23 (Silver) — Click to view Stats Card"`.
   - Name row has two icon buttons, not three: `Profile options` (opens `Also known as #handle` +
     `Copy Profile URL`) and an activity pulse icon linking to `/@name/activity`.
   - XP block: `Level n` / `n / n XP` plus a right-aligned `XP details and daily limits` line under the bar.
   - Big stats are bare columns (no boxes): number above small uppercase label.
   - Watchlist tabs are `<button>` chips `Label (count)`, active = primary bg + black text, inactive =
     `#141414` + gray-400 with per-status lucide icon colour; zero-count tabs still render.
   - Empty/private states: `Private Watchlist` / `No Anime Found`.
2. **Activity** (`/@name/activity`) — `Past year` heatmap (53×7, month letters, Less/More swatches),
   `Library` donut + three percentage bars, range tabs `30 days | 90 days | 1 year | All time`,
   six tiles (Watch time, Episodes, Anime, Completed, Comments, Active days n/30), then
   `Watch time` line panel, `Top genres`, `When they watch` 7×24 grid, `Most watched`.
   Our build keeps the exact geometry; every number comes from `/api/v1/public/<name>/stats`
   (real rows only — both v2 accounts are empty, so 0s render, matching the reference's empty state).
3. **Stats card modal** (from the level crest) — 360px card, `PROFILE STATS` + `LV n` chip,
   `USR_ID // @NAME`, dashed green rule, 5-axis radar (`GRIND`, `YAPPER`, `SUPPORT`, `BINGE`,
   `STREAK`) with `▾ value` chips, footer brand + `DATA_LINK_SECURE / SYS.REPORT`, and the
   floating download/reset/close stack to the right. Implemented in `src/lib/components/StatsCard.svelte`;
   axes are fed from real stats (episodes, friends, completed, active days) and read 0 when empty.
