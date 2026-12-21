# Activity page, error envelopes, write paths and the route sweep — 2026-12-21

Second extraction pass. Same account, same method. Everything under
`docs/reanime-notes/extract-2026-12-21/{activity,errors,writes,routes}/`.

---

## 1. `/@J5rdyn/activity` — the page you asked for

**Layout.** Route-scoped CSS class is `c-1jlwqbl`; the whole rule set is in
`activity/ac.css` (10.7 KB). The heatmap grid uses its own scope, `c-6nw786`.

```
main.flex-1.pt-16.pb-0
└── div.relative.sb-bleed-bg.min-h-screen.bg-[#06070a].text-gray-100
    ├── header.sb-bleed.-mt-16.bg-[#0a0b…]
    │   ├── div.sb-bleed-layer > div.ac-hero-blur + gradient overlay
    │   └── a.ac-back + div.ac-id  (h1 "J5rdyn" · span "· Activity" · "Level 23 / 7,500 XP" · streak)
    └── main.mx-auto.max-w-7xl.px-4.pb-16.sm:px-6.md:px-8
        ├── div.ac-row.has-side   → 2 × section.ac-card
        ├── div.ac-bar > nav.ac-tabs (30 days / 90 days / 1 year / All time)
        ├── p.ac-bar-note         → "Compared with the 30 days befo…"
        ├── ul.ac-tiles           → 6 × li.ac-tile
        ├── div.ac-row.has-side   → Past year + Library
        ├── div.ac-row.has-side   → Watch time + Top genres
        ├── div.ac-row.has-side   → When they watch + Most watched
        └── div.ac-row.has-side   → Recent activity (ac-feed) + ac-stack (Season report, All time)
```

**The six tiles** are the range summary: `Watch time`, `Episodes`, `Anime`, `Completed`,
`Comments`, `Active days`. They carry a delta chip when a comparison window exists, and a
sub-line when it helps:

| Range | Tile values observed |
|---|---|
| 30 days | `Watch time 0m · Episodes 0 · Anime 0 · Completed 0 · Comments 0 · Active days +1 1/30` |
| 90 days | `Watch time −100% 0m · Episodes −100% 0 · Anime 0 · Completed −100% 0 · Active days −94% 1/90` |
| 1 year | `Watch time +202.7K 56h 18m · 3h 19m per active day · Episodes +141 141 · Anime 22 · 6.4 episodes each · Completed +1 1 · Active days +17 17/365` |
| All time | `Watch time 56h 18m since Jul 2026 · Episodes 141 · Anime 22 · Completed 1 · Comments 0 · Best streak 3 days` |

Note the difference: rolling ranges show deltas, All time swaps the delta slot for
`since Jul 2026` and replaces "Active days" with "Best streak". That is a data-shape
decision inside the tile component, not a CSS one.

**Range tabs are client-side.** One network call for the whole page
(`/api/v1/public/J5rdyn/activity?limit=5`); clicking 30 days / 90 days / 1 year / All time
re-renders from data already in the page. No refetch. That is the opposite of what I
assumed earlier.

**Heatmap spec** (555 cells, `.heat-grid` is `grid-template-columns: repeat(54, 1fr)` ×
`repeat(7, 1fr)`, `gap: 3px`, cells 11 px):

```html
<span class="heat-cell is-0 c-6nw786" style="--col: 0; --row: 0" title="Dec 15: nothing"></span>
```

- Levels are classes `is-0` … `is-4`; `is-0` is `rgba(255,255,255,0.05)`.
- Position comes from `--col` / `--row` CSS variables, not DOM order.
- **The tooltip is the native `title` attribute** — `"Dec 15: nothing"`. There is no custom
  tooltip component on this page.
- Two heatmaps render: "Past year" (54 columns) and "Past 6 months" (27 columns), plus a
  "When they watch" variant with hour buckets.
- Legend is `span "Less"` … swatches … `span "More"`.

**The nine cards**, in order, with measured heights at 1440: Past year 235, Library 235,
Watch time 340, Top genres 340, When they watch 360, Most watched 360, Recent activity 505,
Season report 196, All time 293. All card HTML is in `activity/cards.html`.

**Activity feed API.**

```
GET /api/v1/public/{name}/activity?limit=5
{"has_more":false,
 "items":[{"kind":"list","time":"2026-11-27T04:13:38.463Z",
           "link":"/anime/attack-on-titan-season-3-d5sm7p","folder":"PLANNING",
           "anime":{"id":"d5sm7p","slug":"…","title":"…","titleRomaji":"…","cover":"…"}}],
 "library":true,"next_before":"","success":true}
```

`kind` is the event type (`list` observed), `next_before` is the pagination cursor that
pairs with `has_more`. `library` is a boolean flag, presumably "their list is public".

## 2. Error envelopes — previously a total blind spot

API errors are one shape: `{"error":"<human sentence>"}`.

| Request | Status | Body |
|---|---|---|
| `GET /api/v1/public/nosuchuser_zzz999` | 404 | `{"error":"User not found"}` |
| `GET /api/v1/public/nosuchuser_zzz999/activity` | 404 | `{"error":"User not found"}` |
| `GET /api/v1/nope/route` | 401 | `{"error":"Unauthorized Access"}` |
| `GET /api/v1/anime/nosuch-anime-zzz` | 400 | `{"error":"could not extract anime ID from identifier"}` |
| `GET /api/v1/user` without cookie | 401 | `{"error":"Missing or invalid token"}` |
| `GET /api/v1/user` with garbage cookie | 401 | `{"error":"Missing or invalid token"}` |
| `GET /api/v1/shop/catalog` with a valid cookie | 401 | `{"error":"Unauthorized"}` (different scope — the shop wants something else) |
| `GET /api/v1/search` (no `q`) | 200 | returns everything, `"query":"*"` |

**No rate limiting observed**: 25 rapid requests to `/api/v1/search` all returned 200.

Page-level 404s come in two flavours:

- Any unmatched route, and any `/@user` that does not exist → HTTP 404 with a centred
  `404` and the sentence *"We couldn't find the page you're looking for., please try again
  later."* — the double punctuation is theirs, keep it if you want the copy exact.
- `/anime/{bad-slug}` → **HTTP 200** with an in-page `404 / Anime not found / Go Home`.
  A soft 404 inside the anime layout. Two different error systems in one site.

## 3. Write paths — the first POSTs I have ever seen from this site

**Watchlist status change** (the pencil → "ADD TO LIST" panel):

```
POST /api/v1/watchlist
{"animeId":"attack-on-titan-season-3-d5sm7p","folder":"WATCHING"}

200 →
{"animeId":"d5sm7p","completedAt":null,
 "createdAt":"2026-11-27T04:13:38.457Z","folder":"WATCHING",
 "lastUpdated":"2026-12-21T16:41:11.601067765-06:00","notes":"",
 "rewatchCount":0,"startedAt":{"year":2026,"month":12,"day":21},
 "userId":"6a691ea7b8c0161bead7"}
```

Notes that matter for a rebuild:

- `animeId` is the **slug** (`attack-on-titan-season-3-d5sm7p`), but the response's
  `animeId` is the short id (`d5sm7p`). The client sends slug, the server answers id.
- `folder` is the enum `WATCHING | REWATCHING | PLANNING | COMPLETED | PAUSED | DROPPED`,
  upper-case.
- The server stamps `startedAt` when the folder becomes WATCHING and nulls `completedAt`.
- Setting a status **closes the panel** — one click, panel gone, grid re-renders.
- I reverted the change with the same endpoint (`"folder":"PLANNING"`); the account's
  counts are back to 1 completed / 2 watching / 6 planning.

**The panel itself** (`writes/addtolist.html`, 189 px wide at x=139, y=641):
header "ADD TO LIST" with a close X, then six rows — Watching, Rewatching, Planning,
Completed, Paused, Dropped — each with a lucide icon; the current folder row shows a ✓ and
is highlighted. Rows are `<button>`s, so keyboard traversal works out of the box.

**Client → server WebSocket events** (the other half of the protocol I only had server
frames for):

```json
{"event":"ping"}
{"event":"watch_user","data":{"username":"j5rdyn"}}
{"event":"subscribe_chat","data":{"since":0}}
{"event":"watch_friends","data":{"grant":"<presence grant>"}}
```

**Still unobserved: chat send.** I typed into the real textarea
(`textarea.c-87anbi`, placeholder "Say something to the room…"), pressed Enter, then clicked
`[aria-label="Send"]`; no POST and no WS frame resulted. Either the composer is gated
(verification, rate limit, or room state) or the send path needs an event I did not
synthesise. Recorded as unknown rather than guessed.

## 4. Route sweep — 21 routes captured, and two of our pages do not exist upstream

Each directory under `routes/` holds `page.html`, `shot.png` (full page), `api.json` and
`text.txt`.

| Route | Status | First line of content |
|---|---|---|
| `/shop` | 200 | "Shop — Spend your Selenite on exclusive avatar frames, collectibles and…" |
| `/xp` | 200 | "Profile — Your XP — What you earned, what didn't count and why, and how mu…" |
| `/leaderboard` | 200 | "HALL OF FAME — TOP COMMENTS THIS WEEK — 1 KMAX • 2d ago …" |
| `/watchlist` | 200 | "Watchlist — Manage and organize your anime journey" + Search/Folder filters |
| `/continue-watching` | 200 | "Continue Watching — Pick up right where you left off" |
| `/lists` | 200 | "My Lists — Curate and share your own anime folders" + "No folders yet" |
| `/friends` | 200 | "Friends — 0 of 250 friends — Requests / Notifications / Blocked / Send…" |
| `/notifications` | 200 | "Notifications — Stay updated with your community and anime activity" |
| `/watch2gether` | 200 | "Watch2Gether — All / Live / Waiting / Ended / Friends' Rooms / My Rooms" |
| `/schedule` | 200 | "Weekly Schedule — Keep track of your favorite anime airing times" |
| `/search` | 200 | "Search anime on Re:ANIME" + Genres/Year/Tags/Character facets |
| `/community` | 200 | "COMMUNITY HUB — Join the discussion, share your art…" |
| `/home` | 200 | "Watch the latest anime episodes free on Re:ANIME" |
| `/news` | 200 | "News — Announcements, updates and seasonal guides" |
| `/anime/{slug}` | 200 | type/episodes/duration/status/start-date fact table |
| `/guides` | 200 | "HOME / GUIDES — How the site works and how to get the most out of…" |
| `/profile/{preferences,security,sync}` | 200 | settings shell, 12 API calls each |
| **`/quests`** | **404** | does not exist |
| **`/messages`** | **404** | does not exist |

`/profile/quests` and `/profile/daily` return 200 but only because the profile layout
answers; they make no quest API call and render the settings shell. **Reanime has no quests
page and no daily-claims page** at any path I probed (`/quests`, `/daily`, `/rewards`,
`/profile/quests`, `/profile/daily`, `/shop/quests`, `/season`, `/stats`).

That matters for us: `src/routes/quests` and `src/routes/messages` in this repo are
inventions, not clones. If the goal is parity, they should either be removed or clearly
marked as additions.

## 5. New endpoints found in this pass

| Endpoint | Shape |
|---|---|
| `GET /api/v1/site/config` | `{"email_verification_enabled":true,"require_verified_email_chat":false,"require_verified_email_community":false,"require_verified_email_episode_comments":false}` — the feature-flag surface |
| `GET /api/v1/user/notification-overrides?limit=1` | per-folder notification preferences, 866 B |
| `GET /api/v1/leaderboard` | 25 KB payload |
| `GET /api/v1/user/anilist/info` | 404 at this path; the client calls it anyway |
| `GET /api/v1/shop/catalog`, `/shop/items` | 401 — the shop needs an auth scope the session cookie does not carry |

## 6. Remaining unknowns after this pass

- Chat send contract (POST vs WS, payload, rate limits).
- Shop internals (401 on the catalog; the page renders from a different call).
- Party protocol (`/watch2gether/*` frames).
- Episode-level progress writes (`/api/v1/watchlist` covers folder only; progress is
  elsewhere and I have not seen it fire).
- Whether `/api/v1/leaderboard` drives the three-column Hall of Fame layout or only the
  comment ranking.
