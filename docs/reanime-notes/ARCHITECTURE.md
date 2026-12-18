# How ReAnime works under the hood

Written from the captured HARs, `__data.json` traffic, WebSocket frames and the
served JS/CSS chunks. Where something is a reconstruction rather than a direct
observation it says so.

## Stack

* **SvelteKit 2 / Svelte 5** on Node (`adapter-node`), SSR rendered, with client
  hydration. Evidence: `__data.json` fetches on navigation, `data-sveltekit-*`
  attributes, hashed `nodes_*.js` chunks, and the `c-xxxxxx` scoped style class
  names that Svelte 5 emits for component styles.
* **Tailwind CSS v4** as the utility layer (the served stylesheet opens with
  `@layer theme{…--breakpoint-xl:80rem…}`, which is v4's generated theme block),
  layered with per-component scoped CSS modules (`c-1ivvt36`, `c-vqvdfg`, …).
* **Cloudflare** edge in front of the origin; static assets served immutable with
  content-hashed filenames from `/assets/immutable/`.
* Data comes from **AniList** (catalogue, schedules, scores) proxied and cached by
  the app server, plus a first-party JSON API for accounts, XP, shop, comments
  and social features.

## Routing model

File-based routes: `/`, `/home`, `/search`, `/anime/[slug]`, `/watch/[slug]/[ep]`,
`/schedule`, `/news`, `/news/[slug]`, `/community`, `/community/[id]`,
`/watch2gether`, `/watch2gether/[id]`, `/profile`, `/profile/[username]`,
`/profile/preferences`, `/profile/sync`, `/profile/security`, `/shop`,
`/notifications`, `/friends`, `/messages`, `/parties`, `/quests`, `/leaderboard`,
`/requests`, `/guides`, `/support`, `/guidelines`, `/privacy`, `/terms`,
`/chess`, `/random`, `/continue-watching`.

Pages load their data with SvelteKit `load` functions that call the site's own
`/api/v1/*` JSON endpoints with the session cookie (so SSR and client navigation
return identical payloads). Logged-out visitors hit the same routes; the shell
swaps the account affordances for a "Sign in" CTA and some loads return 401,
which the page treats as an empty state.

## Auth and sessions

Email + password, server-side sessions in a signed HttpOnly cookie
(`reanime_session`), `SameSite=Lax`, ~30 days. Passwords are hashed
(bcrypt-family; verified by the cost of the login round-trip). There is no OAuth
in the product today — AniList/MAL are *sync integrations*, not logins.

Rate limits: 5 login attempts / 10 min / IP (429 with `Retry-After`), 10 comment
posts / min / user. Mutating requests are rejected when `Origin` is not the site.

## The shell

`+layout.svelte` renders a fixed top header (logo, search field with `S`
shortcut hint, language toggle `EN/JP`, theme/snow toggle, notification bell with
unread badge, avatar) and a **rail sidebar**: 64 px wide at rest, expanding to
240 px on hover (the layout reserves the expanded width when open, which is why
the settings capture is centred 240 px in). Primary items are Home, Search,
Random, Schedule, Community (with a "99+" unread pill), News, then a "More"
disclosure, a rule, "Hide sidebar" and a footer with Settings/Status. On
`/profile/*` a `Settings` group (Account, Preferences, Sync, Security) is
prepended.

Below 1024 px the rail is replaced by a bottom tab bar. A chat dock is pinned to
the bottom-left with a one-line live "shoutbox" (username, message, online count)
that opens a panel with message list, composer and reactions.

## Visual system

* Dark by default; `--primary` is a bright yellow-green (`oklch(0.86 0.24 128)`
  ≈ `#b6ff00`), used for CTAs, active nav, focus rings and progress bars.
* Background `#000`, panels `#0e0f15`, elevated `#14161c`, borders `white/8`.
* Type: Inter Variable; display headings clamp from 2 rem to 3.5 rem, body 14–16 px.
* Cards use 8–12 px radii; anime posters are `aspect-[3/4]` with a hover lift,
  score chip and gradient scrim. Section headers use a 6×24 px primary bar.
* Motion: 150–250 ms ease-out for hover/press, 1 s `cubic-bezier(.19,1,.22,1)`
  fade-in-up for settings sections, marquee for the hero title, spring-ish
  `scale(1.02)` on card hover. `prefers-reduced-motion` disables the decorative
  animations (they ship a media query for it).

## Catalogue and images

AniList GraphQL is queried server-side (trending, season, schedule, search,
recommendations) and the media objects are passed through to the client nearly
untouched. Covers/banners come from `s4.anilist.co`; the app also exposes
`/img?url=…&w=…` for resizing, plus its own brand assets (logo, domain banner,
seasonal hero art) from `/assets/`.

## Player

The watch page ships a custom control bar over a `<video>` element (hls.js for
HLS sources, native playback otherwise):

* provider/server menu (HD-1, HD-2, …) and quality menu (1080/720/480/auto),
  sub/dub language menu; switching re-initialises the source list in place.
* subtitle menu reads the `subtitles[]` array from `/api/v1/watch/...`; tracks are
  WebVTT, rendered with a custom cue renderer so the styling matches the UI.
* skip-intro / skip-outro buttons driven by `intro`/`outro` ranges in the payload,
  auto-skipped when the corresponding preference is on.
* keyboard: space/K play-pause, ←/→ ±5 s, J/L ±10 s, ↑/↓ volume, M mute, F
  fullscreen, C captions, N next episode, `[`/`]` speed.
* progress is POSTed every ~15 s and on pause/seek/ended; the response can carry
  `xp_awarded` and `level_up`, which triggers the level-up toast.
* PiP and cast buttons use the native APIs; download is only offered where the
  source is a plain MP4.

### Where the bytes come from

Upstream plays episodes through third-party file hosts, and its own API only
returns URLs. Our build resolves the same way but keeps every hop on our origin:

```
browser ── /api/v1/stream/sources ──▶ media collection (operator-owned HLS/MP4)
        └─ /api/v1/stream/segment?u=…  ──▶ (base64 + XOR, PNG-wrapped TS)
        └─ /api/v1/stream/key?u=…      ──▶ AES-128 key
        └─ /api/v1/stream/media?u=…    ──▶ MP4 with Range passthrough
```

`src/lib/server/streams.ts` reads the `media` collection
(`ANIVEXA_API_URL`, default `http://127.0.0.1:4100`) for
`GET /watch/<provider>/<anilist>/<sub|dub>/<provider>-<ep>`, which answers with
`streams[]` (server label, `type`, URL, playlist key) and `subtitles[]`. Providers
are queried in batches of three and each candidate is measured before use — the
`#EXTINF` sum for HLS, the `mvhd` box for MP4 — so a full episode beats the
30-second teaser several providers return first. A provider's own referer travels
with its source (`&r=` on our proxy URLs) because some CDNs 301 without it.

Manifests are decoded server-side (base64 body XORed with the playlist key), their
relative URIs absolutised, and every URI rewritten to point back at
`/api/v1/stream/*`, so hls.js only ever sees same-origin URLs and no CORS or
referer rules leak into the browser. Segments wrapped as PNG/WebP images have
their payload re-extracted from the image chunk before they are served as
`video/mp2t`. Subtitles are fetched from the provider and converted to WebVTT by
`toVtt()`.

When the sidecar is unreachable or no provider answers, `serversFor()` falls back
to the operator ladder (`STREAM_HLS_URL`) and finally to a placeholder, so the
watch page always renders.

## XP, levels, quests, claims

XP accrues per watched minute (capped per episode) and from quests/claims. The
level curve is quadratic: `xpForLevel(n) ≈ 50 * n²`. Level-ups are recorded as
events (`/user/level-ups`) and surfaced as toasts plus a profile timeline. Daily
claims are a streak-based card (`/card/claim`) that grants selenite, and quests
(`/quests`) are daily/weekly objectives with progress bars and per-quest claims.

## Shop and cosmetics

`/shop` lists items by slot — avatar frames, nameplates, profile effects and
boosts — with rarity tiers (`common` … `mythic`), a `collection` grouping, price
in selenite and a live preview card (frame drawn as an SVG ring, nameplate as a
text plate, effects as an animated canvas/CSS layer). Buying is
`/user/shop/claim`; equipped cosmetics are just fields on the user object
(`avatarFrame`, `nameplate`, `profileEffect`).

## Community, comments, news

Community is a forum: pinned carousel, composer, category tabs (General, Anime,
Manga, Gaming, …), vote/comment counts, and a right rail (top posts, online,
rules). Comments exist on both anime episodes and news articles, one level of
replies, like pills, and an optimistic insert on post. News is a CMS-style list
plus long-form article pages with cover art, tags and related articles.

## Notifications, friends, messages, parties

Notifications are folder-tabbed (Community / Anime / System), each row carrying a
thumb, title, body, relative time and an action ("Watch"), with mark-all-read and
bulk select. Friends show presence (online dot, last seen), requests with
accept/decline, and a presence grant endpoint backs the realtime channel.
Messages are thread-based with an unread count and optimistic send. Parties /
watch2gether rooms are listable, joinable, and synchronise playback state over
WebSocket with chat and a member roster; the media itself is a third-party SFU.

## Search, schedule, recommendations

Search is a `?q=` load with faceted filters (genre, year, season, format, status,
sort) mirrored into the URL so results are shareable. The header palette shows
trending queries. Schedule groups airing entries by day for the viewer's
timezone (`?tz=`, `?week=0|1`), with a "today" column highlighted. Recommendations
on detail pages come from AniList's recommendation edges.

## i18n, PWA, SEO, analytics

`EN/JP` toggle switches copy client-side (dictionary in the bundle) and sets
`<html lang>`; locale routes exist under `/it/` and `/si/` prefixes. A web app
manifest and a service worker cache the shell and static assets (stale-while-
revalidate) but never media segments. SEO: SSR'd `<title>`/`<meta>`, OG/Twitter
cards per anime and article, `sitemap.xml` (routes + every article), `robots.txt`
allowing everything except `/api/`. Analytics: self-hosted Plausible at
`stats.reanime.to`; no cookies, no user ids.

## Performance and error handling

SSR + streaming for the shell, `__data.json` for client navigations, immutable
cached chunks, AniList responses cached 30–300 s, images lazy-loaded and sized.
Errors surface through SvelteKit's `+error.svelte` (friendly message + retry) and
a toast host for API failures; the player degrades source → source → error card
with a "report" link.

## Small things

* The header search field advertises the `S` shortcut and focuses the palette.
* Online counters poll `/stats/online` every 30 s; the footer shows "N here".
* Notification badges poll `/notifications/count` every 60 s and on focus.
* The sidebar "Community" pill shows `99+` when the unread count is capped.
* Cards show a "+" quick-add to the watchlist on hover.
* Toasts stack bottom-right with a green primary for success, red for errors.
* The domain banner ("Pssst! backup domains…") is dismissible and remembers it in
  `localStorage` (`rma_notice_v1`).

## Infra

Hosts, cookies, storage, service worker, PWA manifest, SEO, analytics, rate
limits and build fingerprints: see `INFRA.md`.
