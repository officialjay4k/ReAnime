# reanime.cz/@j5rdyn — full extraction, 2026-12-21

Target: `https://reanime.cz/@j5rdyn`, logged in as the owner account, 1440×900 Chromium
(headless Playwright), cold cache, plus 768 / 390 / 1920 viewports and a scripted pass
over every panel, tab, menu and hover state on the page.

Everything lives in `docs/reanime-notes/extract-2026-12-21/` (30 MB, 280 files). Nothing
here was re-typed from memory: the HTML is the page's own `outerHTML`, the CSS is the
page's own stylesheets, the JSON is the API's own responses.

Credentials were typed nowhere in this tree. The auth cookie was supplied to the browser
from a cookie jar outside the repo and is not in any file here.

---

## 1. What is on disk

| Path                  | Contents                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `html/`               | 9 component fragments + full-page renders + sprite + nav map                                  |
| `css/`                | `cssom.json` — every rule of every stylesheet, post-Tailwind, in cascade order                 |
| `assets/*.css`        | the 16 stylesheets the page served (byte-identical)                                           |
| `assets/*.js`         | 132 JS chunks, 1.3 MB total (entry, entry_app, nodes_8, and every shared chunk)                |
| `assets/_api_*`       | raw API response bodies as they crossed the wire                                               |
| `api/`                | `network.json` (174 requests), `headers.json` (per-URL response headers), re-fetched API shapes |
| `states/`             | 58 files: one `outerHTML` + animation dump per UI state                                        |
| `shots/`              | 32 screenshots (1440 full, 390, 768, 1920, plus one per state)                                  |
| `storage/`            | `storage.json` (localStorage, sessionStorage, IDB, caches, SW) + `cookies.json`                 |
| `fonts/`              | `fonts.json` — `@font-face` rules and the loaded font list                                     |
| `img/`                | `images.json` — every `<img>` (with srcset, natural size) and every `background-image`          |

## 2. Page anatomy (exact, from the DOM)

```
main.flex-1.pt-16.pb-0.c-1fpe2v8
└── div.min-h-screen.bg-[#070707].text-white            ← profile route root
    ├── (header band — html/header-band.html, 60 KB)
    │     banner layers, cover-micro-grid, cover-vignette, crest, name, XP rail, stat trio
    ├── div.mx-auto.min-h-screen.max-w-7xl.pb-12
    │   ├── div.animate-fade-in.relative.z-50.border-b.border-white/5.bg-[#0a0a0a]/30.px-4.py-4.sm:px-6.md:px-8
    │   │   └── div.flex.flex-col.gap-4
    │   │       ├── h2 "Watchlist" + "9 anime" counter (right)
    │   │       └── div.folder-embla.overflow-hidden > div.flex.gap-2
    │   │            7 buttons, active = bg-primary text-black
    │   └── div.px-4.pt-6.pb-8.sm:px-6.md:px-8
    │       └── div.grid.grid-cols-2.gap-4
    │             sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))]
    │             md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]
    │             xl:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]
```

At 1440 that resolves to a 1216 px track, six columns, 189 px cards, first card at x=102.

### Watchlist card (`html/card-one.html`, verbatim)

```
div.group.animate-fade-in-up.relative.mb-6.c-1mbtnmg[style="animation-delay: 0s"]
└── a.group.block.hover:-translate-y-1.transition-transform.duration-200.c-yufc76
    ├── div.relative.mb-3.aspect-[3/4].w-full.c-yufc76
    │   ├── div.absolute.inset-0.overflow-hidden.rounded-lg.bg-zinc-900
    │   │     .shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)].c-yufc76
    │   │   └── img.h-full.w-full.object-cover.transition-opacity.duration-300.opacity-100
    │   │         [loading=lazy decoding=async]  ← AniList CDN cover
    │   ├── div.absolute.top-1.5.right-1.5.z-30.opacity-100.transition-opacity.duration-150
    │   │     .sm:opacity-0.sm:group-hover:opacity-100
    │   │   └── button.flex.size-7.rounded-full.bg-black/70.hover:bg-black/90
    │   │         [aria-label="Manage Watchlist"] > svg > use#pr-icon-pencil.size-3.5
    │   └── span[data-slot=badge].rounded-4xl.border.py-0.5 …  ← score + cert, top-left
    └── h3 … title (marquee via --overflow) + meta line "TV · 24m"
```

The card carries `c-yufc76`, whose whole stylesheet is the marquee keyframes plus
`preserve-3d` / `backface-hidden` / `rotate-y-180` helpers — the layout is pure utility
classes, so the utilities are the thing to copy, not a scoped block.

### Tabs (`html/tabs-row.html`)

```
div.folder-embla.overflow-hidden.c-1mbtnmg
└── div.flex.gap-2[style="transform: translate3d(0px, 0px, 0px)"]   ← Embla carousel
    ├── button.flex.shrink-0.items-center.gap-1.5.rounded-md.px-3.py-1.5.text-xs.font-medium
    │     .transition-colors.bg-primary.text-black                     (active)
    └── button.…bg-[#141414].text-gray-400.hover:bg-[#1a1a1a].hover:text-white
          > svg.lucide.size-3.text-primary + span + span.opacity-80 "(2)"
```

Counts are live: `All (9) Watching (2) Rewatching (0) Planning (6) Completed (1) Paused (0)
Dropped (0)`.

### Crest (`html/level-rail.html`)

`button.group/crest.absolute.-bottom-2.lg:-bottom-2.5.left-1/2.z-30.-translate-x-1/2
.hover:scale-[1.03].hover:brightness-115.active:scale-[0.98]`, `title="Level 23 (Silver) —
Click to view Stats Card"`, `aria-label="LV 23, view player stats"`, containing a 36×42
hexagon SVG (`#crest-bg-silver` gradient, `stroke="#06b6d4"`).

### Stats card modal (`states/crest-stats-card.html`)

```
div.dialog-backdrop.fixed.inset-0.z-[10010][role=button][aria-label="Close stats modal"]
└── div.tilt-wrap.relative.w-full.max-w-[360px][role=dialog].c-lkagax
    └── div.flip-card[style="transform: rotateY(0deg) rotateX(0deg)"]
        └── div.dialog-panel.card-face.relative.w-full.p-8.overflow-hidden.c-lkagax
            ├── div.dialog-top-edge / span.lobby-arc / span.lobby-dots
            └── "Profile Stats" heading + div.beveled-tag
```

The `c-lkagax` rules (tilt, flip, panel, arc, dots, bevel) are in
`assets/_assets_immutable_assets_nodes_8.B3oEWbb4.css`.

## 3. States captured

| State                    | Files                                                  |
| ------------------------ | ------------------------------------------------------ |
| default 1440             | `html/profile.outer.html`, `shots/profile-1440.png`     |
| 1920 / 768 / 390         | `shots/profile-{1920,768,390}.png`                      |
| tab 0–6                  | `states/tab-{0..6}.html` + shots                        |
| card hover               | `states/hover-{card-link,title}.json`, `shots/hover-card.png` |
| tab hover                | `states/hover-tab.json`                                 |
| nav hover                | `states/hover-nav.json`                                 |
| stats modal              | `states/crest-stats-card.html`                          |
| profile options menu     | `states/profile-info.html`                              |
| user menu                | `states/user-menu.html`                                 |
| status picker            | `states/status-picker.html`                             |
| locale menu              | `states/locale-menu.html`                               |
| notifications (Alt+T)    | `states/notifications.html`                             |
| search overlay + typed   | `states/search-overlay.html`, `states/search-typed.html` |
| global chat closed/open  | `states/global-chat-open.html`, `states/chat-open-full.png` |
| chat rules / emoji / expanded | `states/chat-{rules,emoji,expanded}.html`          |
| Christmas switch on      | `states/xmas-switch-the-christmas-look-on.html`, `states/xmas.html` |
| sidebar hidden           | `states/sidebar-hidden.html`, `states/sidebar-hidden-settled.html` |
| scrolled to bottom       | `states/scrolled-bottom.html`                           |
| loading (API delayed 4 s)| `states/loading.html`, `shots/loading.png`              |
| keyboard focus           | `states/focus.json`, `shots/focus-tab.png`              |

## 4. Network

174 requests on first load, 160 bodies retained. Breakdown by type: 132 script, 16
stylesheet, 12 image, 9 fetch, 3 xhr, 1 font, 1 document.

Hosts:

- `reanime.cz` — app, `/api/v1/*`, `/assets/immutable/*`
- `s4.anilist.co` — anime cover art
- `realtime.reanime.cz` — WebSocket (`wss://realtime.reanime.cz/ws?ticket=…`)
- `static.cloudflareinsights.com` — Cloudflare analytics beacon
- `llvpn.com`, `luugy.com`, `my.rtmark.net` — ad/redirect inventory, loaded on the page
  even though the manifest advertises "no ads"

Headers (`api/headers.json`): Cloudflare in front, `cache-control: no-store` on the HTML,
`/assets/immutable/*` immutable with long max-age, CSP is only
`frame-ancestors 'self'; object-src 'none'; base-uri 'self'`.

## 5. API catalog (all GETs verified 200 with the session cookie)

| Endpoint                        | Shape (observed)                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `/api/v1/public/{name}`         | `{success, user:{name, displayName, bio, pfp, banner, anilistBanner, avatarFrame, nameplate, profileEffect, profileEffectOptions, role, joinDate, friendCount, isPrivate, emailVerified, relationship:"self", stats:{totalCompleted, totalPlanToWatch, totalRewatches, …}}}` |
| `/api/v1/public/{name}/card`    | `{issueNo:52039, issuedAt:"2026-11-26T15:22:57.946Z", status:"issued"}`          |
| `/api/v1/public/{name}/xp`      | `{bestStreak:3, level:23, maxLevel:100, streakDays:0, xp:1095, xpIntoLevel:48, xpLevelCost:75}` |
| `/api/v1/user`                  | current user, 510 B                                                              |
| `/api/v1/user/settings`         | `{defaultLang, skipIntro, skipOutro, autoNext, autoPlay, showComments, publicWatchlist, syncPercentage, notifLang, notifFolders:[…], hideWatching, watchingVisibility, watchlist…}` |
| `/api/v1/user/level-ups`        | `{"levelups":[]}`                                                                |
| `/api/v1/user/ws-ticket`        | one-shot ticket for the realtime socket                                          |
| `/api/v1/user/mal/{,info,refresh}` | MAL sync                                                                      |
| `/api/v1/notifications/count`   | `{anime:29, community:0, friends:0, system:0, total:29, success:true}`            |
| `/api/v1/notifications/{,friends,mark-all-read}` | list / mark read                                                   |
| `/api/v1/friends/requests`      | `{…}` 44 B                                                                       |
| `/api/v1/friends/presence-grant`| presence token                                                                    |
| `/api/v1/community/unread-count`| `{"unread_count":4304}`                                                           |
| `/api/v1/radio/catalog`         | `{"enabled":true,"results":[]}` — station offline at capture time                 |
| `/api/v1/radio/{request,skip,voteskip}` | radio control (POST)                                                      |
| `/api/v1/schedule`              | 299 KB — full weekly airing schedule                                              |
| `/api/v1/search?q=…&limit=…`    | 2.4 KB for `attack`                                                               |
| `/api/v1/anime/{slug}`          | detail                                                                            |
| `/api/v1/chat/{send,react,standing,poll,vote}` | global chat                                           |
| `/api/v1/watch2gether/*`        | party                                                                             |
| `/api/v1/auth/logout`           |                                                                                   |
| `/api/v1/contact`               |                                                                                   |

## 6. WebSocket protocol

`wss://realtime.reanime.cz/ws?ticket=<urlencoded ticket>` — 23 frames received, 5 sent in
~30 s of idle:

```json
{"event":"pong"}
{"event":"user_watching","data":{"online":true,"rooms":[],"username":"j5rdyn"}}
{"event":"chat_batch","data":{"epoch":1790668861552576074,"messages":[{"id":"b606afd27e24c8c3","seq":1767565,"name":"justaguy77","username":"justaguy77","color":"#d663d8","text":"why r u so meannn", …}]}}
```

Other event names present in the bundles: `presence`, `online_count`, `party`, `xp`.
Full frame log: `api/websockets.json`.

## 7. Storage keys (from the bundles, `project_r_*`)

`project_r_auth`, `_chat`, `_chat_quick_reactions`, `_chat_reacted`, `_chat_rules`,
`_decree_seen`, `_friends_toast`, `_global_chat`, `_global_chat_leader`, `_guest`,
`_meta_cache`, `_pending_levelups`, `_radio_delay`, `_romaji_titles`, `_side_dock`,
`_sidebar`, `_sidebar_hidden`, `_sidebar_more`, `_ws_host`, `_xmas_clip`.

Runtime values captured in `storage/storage.json`.

## 8. Motion, measured

From `getAnimations()` on load (14 running):

| Animation              | Duration | Easing | Target                        |
| ---------------------- | -------- | ------ | ----------------------------- |
| `trophy-pan`           | 12000 ms | linear | tier name gradient            |
| `trophy-pan`           | 3000 ms  | linear | tier badge sheen              |
| `c-1mbtnmg-fadeIn`     | 1000 ms  | linear | watchlist head panel          |
| `c-1mbtnmg-fadeInUp`   | 1000 ms  | linear | each card, staggered by `animation-delay` |

Hover deltas (computed, before → after):

| Element | Property | Before | After |
| ------- | -------- | ------ | ----- |
| tab     | background | `rgb(20,20,20)` | `rgb(26,26,26)` |
| tab     | colour     | `oklch(0.707 0.022 261.325)` | `rgb(255,255,255)` |
| tab     | transition | `0.15s cubic-bezier(0.4, 0, 0.2, 1)` | same |
| card    | transform  | `none` | `translateY(-4px)` (`hover:-translate-y-1`) |
| pencil  | opacity    | `0` (sm+) | `1` |

## 9. Routes (from `sitemap.xml` → children)

`sitemap-pages.xml` has 38 URLs: `/`, `/home`, `/search`, `/community`, `/news`,
`/watch2gether`, plus 33 `/news/{slug}`. `sitemap-community-1.xml` (10 000) and
`-2.xml` (8 613) are user profile URLs. `robots.txt` allows everything and points at
`https://reanime.to/sitemap.xml`.

`manifest.json`: name `Re:ANIME`, `display: standalone`, `background_color: #000000`,
`theme_color: #000000`, `orientation: portrait`. `sw.js` (16.6 KB) handles `push` with
`icon: /apple-touch-icon.png`.

## 10. What could not be extracted, and why

- **`__data.json`** — the app never fetches one; the profile is server-rendered and client
  navigation re-requests the HTML. Captured 0 after a Home → Back round trip.
- **Source maps** — every `*.js.map` returns 404; the bundles are minified only.
- **Radio widget DOM** — the widget is conditionally mounted and
  `/api/v1/radio/catalog` returned `results: []` (station offline), so no node existed at
  capture time. Its endpoints and storage key (`project_r_radio_delay`) are recorded.
- **Ad iframes** — the ad hosts load scripts, not `<iframe>`s; `document.querySelectorAll('iframe')`
  returned 0 on this page.
- **Watchlist rows** — `publicWatchlist` is `false`, so `/api/v1/public/J5rdyn` hides the
  list; the nine cards on screen come from the authenticated render. The public endpoint
  shape for a private list is therefore unobserved.

## 11. Sanitisation

No cookie value, ticket value, email address or password appears in this tree. The
WebSocket ticket and the session cookie value are both replaced with `REDACTED_TOKEN`, and
the account email, which the site itself prints in the user menu, is replaced with
`REDACTED_EMAIL` — so the captured HTML is byte-identical except for those three strings.

## 12. Last-mile details

**Card title.** `h3.py-1.text-[13px].font-medium.whitespace-nowrap.text-white.truncate.c-yufc76`,
plain text inside, no wrapper spans. The marquee is inert unless the text overflows:
`--overflow: -0px` and `animation-name: none` on every card here, so `.marquee` engages
only when the measured overflow is non-zero. Do not animate titles that fit.

**Stats-card tilt.** `.tilt-wrap` sets `perspective: 1100px`; `.flip-card` takes an inline
transform driven by pointer position, sampled at three corners:

| pointer | transform |
| ------- | --------- |
| left-top | `rotateY(-7.2deg) rotateX(7.2deg)` |
| right-top | `rotateY(7.2deg) rotateX(5.4deg)` |
| centre-bottom | `rotateY(0deg) rotateX(-7.2deg)` |

Max tilt is 7.2°, linear in the offset from centre, applied with no transition (it tracks
the pointer).

**Snow.** No `<canvas>` and zero `xo-*` nodes with the Christmas look off, so the overlay is
mounted only while enabled — it is not a persistent canvas that idles. The enabled DOM is in
`states/xmas-switch-the-christmas-look-on.html`.

**Fonts.** Inter Variable only, two `@font-face` rules (latin, latin-ext), `font-weight:
100 900`, `font-display: swap`, served from `/fonts/*.woff2` and downloaded here.

**Keyboard.** `Alt+T` opens notifications (the aria-label advertises it); the search button
advertises `⌘K`. No other global binding surfaced in the bundles beyond `metaKey`/`shiftKey`
handlers.
