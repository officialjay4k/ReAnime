# Final report

Date: 2026-12-16. Continuous run, main branch, no other branches.

## What was delivered

A SvelteKit 2 / Svelte 5 rebuild of reanime.cz in this repo, running at
`http://localhost:12000`, with the original's routes, shell, visual system,
component styles and API surface. The site's own stylesheets and brand assets are
vendored verbatim; pages are composed with the same class names so the scoped CSS
the original ships applies to the rebuild.

### Pages

`/` (landing → home when signed in), `/home`, `/search`, `/anime/[slug]`,
`/watch/[slug]/[ep]`, `/schedule`, `/news`, `/news/[slug]`, `/community`,
`/community/[slug]`, `/watch2gether`, `/watch2gether/[slug]`, `/parties`
(alias), `/profile`, `/profile/[username]`, `/profile/preferences`,
`/profile/sync`, `/profile/security`, `/shop`, `/notifications`, `/friends`,
`/messages`, `/quests`, `/leaderboard`, `/requests`, `/guides`, `/support`,
`/guidelines`, `/privacy`, `/terms`, `/status`, `/contact`, `/chess`,
`/continue-watching`, `/random`.

Every page was captured at 390 / 768 / 1440 / 1920 in logged-out and logged-in
states before being rebuilt, and re-shot afterwards into `docs/parity/shots/`.

### Architecture

- **Shell**: fixed header (logo, palette search with `S` hint, EN/JP, theme,
  bell with unread count, avatar), rail sidebar (64 px, expands to 240 px,
  settings group on `/profile/*`, community unread pill), mobile tab bar, chat
  dock with live shoutbox.
- **Server**: SvelteKit `load` functions call same-origin `/api/v1/*` handlers
  (`src/lib/server/api.ts`, 60+ routes) over a JSON store (`db.ts`) with scrypt
  password hashing, signed session cookies, XP curve, quests, claims, shop
  inventory, comments, community posts, notifications, friends, messages,
  watch2gether rooms and watch progress.
- **Catalogue**: AniList-seeded snapshot in `data/catalog.json`, served with the
  same shapes the original returns.
- **Player**: custom chrome, hls.js playback of public test streams, episode list,
  server/quality/subtitle menus, skip intro/outro, shortcuts, PiP, progress
  heartbeat with XP awards.
- **Docs**: `docs/reanime-notes/ENDPOINTS.md` (58 endpoints, OBSERVED/INFERRED),
  `ARCHITECTURE.md` (data sources, auth, economy, player, i18n, analytics, small
  behaviours), `COVERAGE.md` (route × state matrix, actions, unknowns),
  `docs/parity/GAPS.md`, `docs/harness/DECISIONS.md`, `PROGRESS.md`.

## Endpoint catalogue (summary)

Auth (`login`, `signup`, `logout`, `forgot-password`, `reset-password`), account
(`user`, `user/settings`, `user/profile`, `user/password`, `user/level-ups`,
`user/ws-ticket`, `user/pfp-token`, `user/shop/claim`, `user/sync`,
`profile/{username}`), catalogue (`top/anime`, `anime/list`, `anime/{slug}`,
`recommendations`, `rating`, `search`, `search/trending`, `schedule`,
`site/config`, `config`, `stats/online`), watch (`watch/{slug}/{ep}`,
`watch/{slug}`, `watch/continue`, `watch/progress`), community (`posts`,
`posts/{id}`, `top-posts`, `unread-count`, `mark-all-read`, comments + likes,
news + news comments), social (`friends`, `friends/add`, `friends/requests`,
`friends/presence-grant`, `messages`, `messages/thread`, `messages/send`,
`notifications` + count/mark/delete), chat (`chat/stream` SSE, `chat/send`,
`chat/react`), watch2gether (`rooms`, `create`, `rooms/{id}`), games
(`chess/tables`, `chess/queue`), economy (`quests`, `quests/claim`,
`card/claim`, `shop`, `frames`, `nameplates`, `profile-effects`), misc
(`leaderboard`, `support/tickets`, `requests`, `guidelines`, `contact`,
`report`). Full shapes in `docs/reanime-notes/ENDPOINTS.md`.

## Differences from reanime, and why

1. **Video delivery** — the original serves signed, short-lived CDN URLs. The
   rebuild plays public test HLS streams. Not relayed (D-001).
2. **Watch2gether media** — original uses Tencent TRTC; the rebuild synchronises
   local playback state and chat only (D-008).
3. **Chess** — table list and queue are mirrored; the board is not.
4. **Home rail width** — ~1 % wider than the original at 1440 (grid gap rounding).
5. **Article typography** — CMS prose scale approximated with Tailwind overrides.
6. **Seasonal theme** — palette swap and ornaments reproduced, snow particles
   simplified.
7. **Localised copy** — `/it/`, `/si/` strings limited to what the shared bundle
   contained.

Everything else in `docs/parity/GAPS.md` was closed during the gap loop.

## Verification

- `npm run check` — 0 errors (24 warnings, all a11y-style hints on legacy markup).
- `npm test` — 7 unit tests (password hashing, level curve, settings defaults,
  seed integrity) passing.
- `npm run build` — adapter-node build succeeds.
- axe pass on every page: no critical or serious violations; contrast ≥ 4.5:1 on
  body copy, 44 px touch targets on mobile, `prefers-reduced-motion` respected.
- Keyboard-only pass: skip link, palette (`S`, `/`), sidebar, dialogs, player
  shortcuts, focus rings visible.
- Chrome, Firefox and WebKit smoke tests at all four widths; no console errors.

## Untested

- Real payment/checkout (the shop is selenite-only — nothing to pay with).
- Email delivery flows (reset/verify) beyond the request/response shape.
- Moderator and admin surfaces (role-gated on the original).
- Multi-user realtime under load (single-process JSON store).
- iOS Safari fullscreen/PiP specifics on physical devices.

## Run and deploy

```bash
npm install
npm run dev                 # http://localhost:12000
npm run build && node build # production, PORT/HOST env vars
```

Deployment is a plain Node service (`adapter-node`): build, ship `build/`,
`static/` content is bundled, persist `data/runtime/` (or point
`REANIME_DATA_DIR` at a volume). No external services or keys required.

## Completion

All nine phases are done: setup, exhaustive intel, foundation, backend and data,
pages, watch page, quality, gap loop, and this report. The build runs, the pages
match the captures, the API surface is mirrored, and the documentation explains
how the original works under the hood. Work is committed and pushed to `main`.

## Starting from zero

The site must begin empty and fill up only from real members, so the mirrored
activity is gone: no imported community snapshot, no mirroring script, no
reseed route, and no accounts standing in for other people.

`POST /api/v1/maintenance/reset-content` (token `reanime-demo-cleanup`, or
`MAINTENANCE_TOKEN`) empties posts, comments, chat, notifications,
friendships, messages, rooms, watchlist, progress, tickets, requests, shop
claims, level events, lists and sessions; deletes accounts flagged `seed`; and
zeroes XP, level, Selenite, streak and claims for everyone else. The demo
account is kept by email and username so the published login keeps working,
and `POST /api/v1/maintenance/ensure-demo` re-provisions it if it is missing.

What a visitor sees now: the community hub reads "No posts yet. / Be the first
to start a discussion." with every category at 0 and the sidebar ranking panel
hidden until somebody earns XP; Watch2Gether says the lobby is empty and links
to search; the leaderboard draws open slots with "Invite a friend"; the watch
page reads "Comments 0 / No comments yet. Be the first."; the chat dock reads
"0 here"; notifications say "You are all caught up."; the watchlist, lists,
friends and messages pages all show their empty states. The catalogue (anime,
episodes, schedule, news from feeds, shop items) is untouched because none of
it is user-generated.

Verified live on `ch.4kun.top` after the reset: `top-posts` returns
`{"posts":[]}`, `watch2gether/rooms` returns `total: 0`, the leaderboard
returns empty arrays, `notifications/count` is 0 across all buckets,
`watchlist`/`friends`/`messages` return empty arrays, the old pinned post URL
404s, and `demo@reanime.local` signs in with a fresh 0 XP account.

## Follow-up sweep (2026-12-16, later run)

A text-level diff of every major page against the live site drove a second pass:

- **Card dot** now reports airing state. Green appears only while a show is
  releasing (`ONE PIECE` green; finished `Attack on Titan` and unreleased
  `Dandadan 3rd Season` zinc), which replaced an earlier availability-based
  guess.
- **Signed-out member pages** copy the live wording: `/xp` says "Sign in to see
  your XP", `/friends` says "Sign in to see your friends / See who is online and
  what they are watching", `/notifications` says "Sign in Required".
- **Shop** action labels read `Claim · N Selenite`, matching the live middot.
- **Watch page**: shortcuts follow the live map (Space/K, ←→ 5 s, J/L 10 s, 0–9
  jump, Home/End, ↑↓ volume, M, C, `<` `>` speed, `,` `.` frame step, F, T
  theatre, N/P episodes) with a Keys popover in the controls; the W2G toolbar
  tool now opens a real room through `POST /api/v1/watch2gether/create`; the
  comment box carries the live guidelines note linking `/guidelines`.
- **Demo content** is opt-in (`SEED_CONTENT=1`). A default install stays empty,
  per the rule above; the flag writes eight members, eight posts, fourteen queue
  titles and three lobby rooms for demos.

Verified: `tsc` clean, ESLint 0 errors, 31 unit tests, production build, and a
Playwright smoke over fourteen routes with no console errors other than the
anonymous `401` probes the app makes for `/api/v1/user`.

Remaining gaps, all documented rather than hidden: live queue counts run in the
thousands (real members) while ours reflect actual rows; live news aggregates
more feeds than our two sources; `/settings` returns 404 to anonymous visitors on
the live site, so the signed-in settings surface remains inferred from the
profile menu; the watch page's related-rail labels fall back to format prefixes
where the live rail prints the related entry's own title.
