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
3. **Chess** — the full board is implemented (chess.js move list, legal-move
   list, 10-minute clocks, resign and draw, PGN export). Verified end to end on
   2026-12-16: open table, join, 20 legal moves at the start, e4 then e5, resign
   settles the game as a white win by resignation.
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

## Addendum — 2026-12-18

### What changed in this pass

**Every linked title now opens with real content.** 47 slugs that the sitemap
links but the mirror never captured (plus bare numeric ids like `/anime/1030`)
used to 404 or render an empty preview. `src/lib/server/anime-resolve.ts` resolves
them against AniList once, maps the record onto the mirrored shape (title, cover,
banner, synopsis, dates, relations, characters with Japanese voice actors, staff,
studios, external links, next airing episode, recommendation ids) and caches it in
`data/runtime/anime-cache.json` + `anime-related-cache.json`. `GET
/api/v1/anime/<id>` awaits the resolver; `/characters` and `/recommendations`
fall back to the cached payload.

**Availability is decided by status, not counters.** `Not yet aired`,
`Not Yet Released` and `Unannounced` all read `Upcoming`, and that check runs
before the episode counters, so Dandadan S3 and Mashle read `Upcoming` while
Attack on Titan reads `Watch Now` and the Madoka film reads `Request to be
Added`.

**Settings are member-only.** `/profile`, `/profile/preferences`,
`/profile/sync` and `/profile/security` each guard in a server `load` (in
addition to the existing `hooks.server.ts` redirect), and the five write
endpoints answer `401` for a guest. A signed-out visitor can no longer reach a
form that edits a username it cannot save.

**Shell polish.** A 2px primary-green `RouteProgress` bar paints on every client
navigation (reduced-motion aware); `Avatar` falls back to `rover.jpg` instead of
a broken image; the leaderboard's "Invite a friend" opens the share dialog and
its rails expand in place, hiding "View all 20" when there is nothing more to
show; tapping a day in the home schedule opens a releases dialog; the watch page
defaults to an episode _row_ list with stills and keeps the grid behind its
toggle; the news grid explains an empty category or search.

### Verification (this pass)

- `npx tsc --noEmit` — clean.
- `npm run lint` — 0 errors, 22 pre-existing warnings.
- `npm test` — 5 files, 31 tests passing.
- `npm run build` — succeeds (client + server).
- Route sweep on the dev server: `/`, `/home`, `/search`, `/schedule`, `/news`,
  `/community`, `/watch2gether`, `/leaderboard`, `/guides`, `/requests`, `/shop`,
  `/quests`, `/notifications`, `/friends`, `/messages`, `/lists`,
  `/anime/attack-on-titan`, `/anime/a-channel-354szx`, `/anime/1030`,
  `/watch/attack-on-titan-p9y2p9` → 200; `/parties` → 404 by design (upstream has
  no parties surface); `/continue-watching` → 302 (auth); `/profile/preferences`
  → 307 (auth).
- `/api/v1/anime/a-channel-354szx/characters` and `/recommendations` return real
  AniList records; `/api/v1/anime/1030` resolves Pom Poko.

### Closed since the last pass

- **Admin panel** — done. `/admin` is server-gated (anonymous redirects to `/`),
  with daily quests, the home notice, the registration gate, shop stock, the
  member table (role select, password reset, ban/unban), comment moderation on
  the existing `hidden` flag, the request queue with approve/dismiss, and
  import/export. Bans drop sessions and refuse login; see the "Admin moderation"
  table in `docs/reanime-notes/ENDPOINTS.md`.
- **Watch2gether** — real presence, host-driven playback with takeover, and
  party chat; two-session verified.
- **Guides** — the extracted index filters 5→1 on "subtitle", links through to
  each detail page, and the back link returns; 0 console errors.
- **Community "Mark all read"** — `POST /api/v1/community/mark-all-read` answers
  200 for a signed-in session and the button issues it from the community page.
- **Christmas look** — verified in Chromium: the toggle sets `html.xmas`, writes
  `xmasTheme=1`, and mounts 96 flakes; the flake SVG no longer logs invalid
  `points`, so the layer runs with 0 console errors.

### Still open

- **Playback sources.** The player is wired to operator-supplied rows
  (`/admin` media form) and a public test HLS stream; no third-party source is
  bundled, by design.
- **Mail.** Password reset and email verification are surfaced in the UI but
  there is no mailer, so the admin reset is the recovery path.
- **WebSocket transport.** Watch2gether polls a 3 s heartbeat instead of holding
  a socket, because the socket is a Worker-side concern; the payloads match.
- **Upstream contrast.** The guide breadcrumb and result counter are upstream
  markup painted at `white/30`; we lift them to `white/62` for 4.5:1, which is a
  deliberate deviation from pixel parity.

Completion statement: the preview, availability, settings-gating, shell,
schedule, watch-list, news, admin-panel, watch2gether, guides and Christmas items
reported earlier are now implemented and verified by typecheck, lint, unit tests,
build, an authenticated browser pass and an axe sweep. What remains is listed
under "Still open" above and logged in `docs/harness/DECISIONS.md` rather than
left implicit.

## Open-to-friends status (2026-12-18)

**Live build:** `2a74376` at `https://ch.4kun.top`, verified from the outside:

| Check                                 | Result                                                       |
| ------------------------------------- | ------------------------------------------------------------ |
| `/api/v1/health`                      | `UP`, `database: postgres`, `users: 0`                       |
| `/home`, `/watch/<id>`, `/anime/<id>` | 200                                                          |
| `/admin` anonymous                    | 303 to sign-in                                               |
| `GET /api/v1/admin/users` anonymous   | 401                                                          |
| signup proof-of-work                  | challenge → solve → token issued                             |
| signup dialog                         | renders email/username/password/confirm plus the human check |

**Store:** zero accounts. The seeded `demo@reanime.local` admin (password published
in the notes) was deleted from the live schema, so the first person to register
becomes Admin. Production uses `PG_SCHEMA=cloudhub`; the `reanime` schema in the
same database is a stray copy and is not read by the deployment.

**Not deployed:** `572352c` (the operator-owned streaming backend: `workers/stream`,
`/media/<key>`, publish/verify scripts) and `0948815` (`/login`, `/register`
aliases). Deploys stopped after `2a74376`; three later pushes never reached the
site. `npm run deploy:check` reports this, and `docs/harness/DEPLOY.md` lists the
causes worth checking (failed build, paused project, build minutes). The tree
itself is green: `svelte-check` 0 errors, 61 tests, `npm run build` and
`ADAPTER=node npm run build` both succeed, and the Vercel function bundle is
36 MB.

**What a friend can do on the live build today:** register (first account becomes
Admin), sign in, browse the catalogue, search, schedule, news, community,
profile, lists, watchlist, XP and quests, shop, messages, parties, notifications.
Playback is limited to whatever the deployment is configured to serve: official
provider links and official YouTube playlists for titles that have them, and the
`media` collection for anything the operator uploads. The streaming edge in
`572352c` is the intended way to make episodes play, and it ships with the next
successful deploy.

## Addendum — 2026-12-19 (interaction sweep, deploys unblocked)

**Live build:** HEAD, verified by asset hash — `https://ch.4kun.top/friends`
serves `_app/immutable/nodes/10.DkwGmLD6.js`, byte-identical to the chunk this
commit builds locally. `npm run deploy:check` agrees ("running the latest
build"); `/api/v1/health` reports `UP`, `database: postgres`, `users: 2`.

**Why deploys resumed.** `VERCEL_TOKEN` is available now, but
`vercel deploy --prod` is refused with `api-deployments-free-per-day` — the free
plan's 100 deployments/day is spent, which also explains the earlier gap. The
GitHub integration deploys every push by itself, so pushes are the deploy path
now; each push lands on `ch.4kun.top` about two minutes later.

**What the sweep changed.** `scripts/audit-buttons.mjs` clicks every visible
button on a route and reports the controls that produce no request, no
navigation and no DOM change. Three were genuinely dead and are fixed:

| Control                            | Was                                                   | Now                                                                                        |
| ---------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Friends tabs                       | no handler; panel never changed                       | sets `tab`, `aria-pressed`, four distinct panels                                           |
| Notifications "Load More Activity" | no handler                                            | client-side paging, 10 rows per folder, hidden when exhausted                              |
| Leaderboard comment votes          | payload had no `id`, `dislikes` was the literal `"0"` | `id` + `user_vote` + real dislike count, optimistic vote to `/community/comments/:id/vote` |

Verified live, not just in the repo: the friends chunk binds
`aria-pressed` and `C("click", a, () => S(_, r.key, !0))`; the notifications
chunk has `slice(0, e(B))` / `e(Z).length > e(B)` and
`A("click", r, () => _(B, e(B)+I))` behind `U.user && e(fe)`; the leaderboard
chunk posts to `/api/v1/community/comments/${id}/vote` and reconciles counts
optimistically.

Two smaller things came out of the same pass. `src/lib/server/radio.ts` kept a
history array that nothing appended to, so the chat dock's "Just played" list
was always empty; finished tracks now roll into it, capped at 20. And
`npm run lint` was reporting 130 errors, all of them inside the captured
upstream bundles under `docs/reanime-notes/` — those paths are ignored now, so
lint is 0 errors / 42 warnings.

**Store hygiene.** The sweep needed accounts, so it created and then deleted
`zzprobe` and `zzaudit`, along with five leftover `probe*` accounts from earlier
sessions and their rows. `data/runtime/db.json` (gitignored) is empty, and
production lists only the two real members on the leaderboard.

**Still untested:** the same list as above — no second engine (Firefox/WebKit)
run this session, no automated axe pass on the pages touched here, and mobile
390 was checked by hand only.

## Addendum — 2026-12-16 (accessibility and cross-engine pass)

That "still untested" line is now closed.

**Cross-engine.** `chromium`, `firefox` and `webkit` each load nine routes at 390
(`/`, `/schedule`, `/community`, `/guides`, `/login`, an anime detail, a watch
page, `/news`, `/requests`): every page returns 200, CLS is 0 (the watch page
0.0009), the first interactive element paints a 2px focus ring, and no console
error comes from our code. Firefox's three errors on `/news` are youtube.com's own
embed rejecting its `__Secure-YEC` cookie in a third-party context. WebKit needed
`npx playwright install-deps webkit` before it would launch here.

**Keyboard.** Tabbing the home page at 390 reaches the skip link first, then the
search field, the filter chip, the suggestion links, the hero buttons — a linear
order with no trap, wrapping back to the skip link after the last control.

**axe.** `npm run a11y:sweep` now drives `scripts/axe-audit.mjs` over 26 routes at
1440 and 390 with the WCAG 2.0/2.1/2.2 A+AA tags, emulating a touch pointer at 390. 52 of 53 page-widths are clean. Eight defects were fixed (primary badge
contrast, password-reveal target, two register-panel labels, the half-star rating
targets, the watch relations counter, the prefs override label, the XP chart axis
and the schedule episode label), and two click-swallowing overlays on poster cards
became `pointer-events-none`, which also makes the watchlist corner button
reachable. One accepted exception is recorded in `docs/parity/ACCESSIBILITY.md`:
the 28px corner action on a 60px poster reports 18px unobscured at 390.

**Tests and gates.** 350 tests in 45 files pass, `svelte-check` reports 0 errors,
`eslint .` reports 0 errors (it now ignores `playwright-report/`,
`test-results/` and the verbatim upstream bundles under `src/lib/vendor/`), and
both the Node and Cloudflare builds exit 0.

## Addendum — 2026-12-23

See `FINAL_REPORT-addendum-2026-12-23.md`: deploys now run from CI after the `verify`
job and are checked against the live `build.commit`, 664 commits landed since the 19th
(playback, XP, comments, search, accessibility, schedule, plates, Christmas, bell,
shop, leaderboard, watch2gether), and the current numbers are 676 tests in 99 files,
tsc 0, eslint 0, both builds 0, axe 0 critical with two serious kept on purpose.
