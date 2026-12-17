# Infrastructure, storage, PWA and analytics

## Hosts

| Host | Role | Notes |
|---|---|---|
| `reanime.cz` | app + API | Cloudflare in front, HTML `cache-control: no-store` |
| `realtime.reanime.cz` | websocket | `wss://…/ws?ticket=`; plain GET returns 400 |
| `static.reanime.to` | user uploads | avatars, banners (`/uploads/<user>.png?t=<mtime>`) |
| `stats.reanime.to` | analytics | self-hosted Plausible, loaded as `/pv.js` |
| `s4.anilist.co` | cover art | AniList CDN, `cache-control: max-age=2678400` |
| `fetch8.flixcloud.cc` | episode thumbnails | seek-bar previews |
| `flixcloud.cc` | stream embeds | the `dataLink` host from `/api/flix` |
| `trtc.rtc.qq.com` | Watch2Gether voice | Tencent TRTC |

Response headers on the app host: `server: cloudflare`, `x-pr-site: 1`,
`referrer-policy: strict-origin-when-cross-origin`, `x-content-type-options: nosniff`,
`alt-svc: h3=":443"`, `cf-cache-status: DYNAMIC`. No HSTS on the app host (AniList
does send it). The `x-pr-site` header is their own marker ("project-r site").

## Cookies

| Name | Flags | Purpose |
|---|---|---|
| `project_r_token` | `HttpOnly; Secure; SameSite=Lax`, ~1 year | session token |
| `APP_LOCALE` | `SameSite=Lax` | `en` or `jp` |

The auth token is never readable from JS — `localStorage.project_r_auth` stores the
string `"httpOnly"` in the `token` slot plus the display fields
(`userId, username, pfp, frame, plate, role`).

## localStorage

| Key | Value |
|---|---|
| `project_r_auth` | `{token:"httpOnly", userId, username, pfp, frame, plate, role}` |
| `project_r_guest` | uuid used for the signed-out socket (`?guest=`) |
| `project_r_prefs` | client preferences |
| `project_r_xmas_hint` | one-shot Christmas overlay flag |
| `project_r_xmas_theme` | seasonal theme toggle |
| `kuudere_theater_mode` | theatre/wide player mode |
| `disable_ads` | ad toggle (persisted, default off) |
| `hide_ad_chnage_announcement` | dismisses the ad-change notice |
| `sync_service`, `syncId`, `syncDate`, `syncFsa`, `syncOrigin` | cross-device sync bookkeeping (`syncOrigin: "gidrator"`) |

`sessionStorage` was empty and `indexedDB.databases()` returned nothing, so the app
keeps no structured client store.

## Service worker and PWA

- Registered at scope `/`, two caches: `project-r-immutable-v1` (hashed assets) and
  `project-r-offline-v1` (offline shell).
- `sw.js` also handles `push` and `notificationclick`: title defaults to `Re:ANIME`,
  body to "You have a new notification.", icon `/apple-touch-icon.png`, badge
  `/favicon-32x32.png`, click opens `data.url` or `/`.
- `manifest.json`: name/short_name `Re:ANIME`, `display: standalone`,
  `orientation: portrait`, `background_color` and `theme_color` `#000000`,
  `start_url` `/`, `scope` `/`, plus the icon set (16/32/180/192/512).

## Fonts and assets

One webfont: **Inter Variable** (`document.fonts` enumerates only that family).
Icons are inline SVG; the logo ships as `/logo-480.png` with `favicon-16x16.png`,
`favicon-32x32.png`, `apple-touch-icon.png`, and `/collage-blur.webp` for the
landing collage.

## SEO

- `robots.txt`: allow everything, `Sitemap: https://reanime.to/sitemap.xml`.
- `sitemap.xml` is an index pointing at `sitemap-pages.xml`,
  `sitemap-community-<n>.xml` (dated) and per-anime sitemaps.
- Every route sets a distinct `<title>` — e.g. `Search Anime | Re:ANIME`,
  `Watch Latest Anime Episodes Free in HD | Re:ANIME`,
  `Weekly Schedule - Re:ANIME`, `<name> (@<handle>) - Re:ANIME`.
- 404 renders `404 — Error | Re:ANIME` with the full shell (status 404, not a
  client-side blank).

## Analytics and error reporting

- Plausible, self-hosted at `stats.reanime.to`, script `/pv.js` (6 KB, posts
  `text/plain` beacons with `keepalive`). No Google Analytics, no Tag Manager.
- No Sentry/GlitchTip bundle was found; `hooks.handleError` only `console.error`s,
  so client errors are not shipped anywhere.

## Rate limits

No rate limiting was observable on public endpoints: 25 sequential
`/api/v1/search/trending` calls and 15 `/api/v1/search?q=` calls all answered 200
with no `retry-after` or 429. Cloudflare is in front, so the real limits (if any)
live at the edge rather than in the app.

## Build fingerprints

- SvelteKit 2 with Vite 5, Svelte 5 runes (`$state`/`$derived` in the compiled
  output), `immutable` asset directory, `__data.json` for client navigation.
- Route chunks are `nodes_<n>.<hash>.js` and `chunks/<hash>.js`; CSS is split per
  component (`AvatarFrame`, `FriendButton`, `ModPanel`, `OnlineStatsTip`,
  `RankTag`, `RankedName`, `TitleDecree`, `UserBadges`, `XmasSnow`,
  `XmasSwitchOverlay`, `sonner`, `input`, `nodes_7`).
- Third-party SDKs in the bundle: Tencent TRTC (voice), Sonner (toasts),
  date-fns (dates), bits-ui style primitives.
