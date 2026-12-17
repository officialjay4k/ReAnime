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

The browser showed six keys; the bundle writes 38. Full inventory, grouped:

| Key | Purpose |
|---|---|
| `project_r_auth` | `{token:"httpOnly", userId, username, pfp, frame, plate, role}` |
| `project_r_guest` | uuid for the signed-out socket (`?guest=`) |
| `project_r_prefs`, `project_r_settings` | client preference mirrors |
| `project_r_sidebar`, `project_r_sidebar_hidden`, `project_r_sidebar_more`, `project_r_side_dock` | nav layout, dock side, "more" disclosure |
| `project_r_theater_mode`, `kuudere_theater_mode` | wide player mode |
| `project_r_romaji_titles` | EN/JP toggle (romaji titles) |
| `project_r_ep_lang_filter` | sub/dub filter on episode lists |
| `project_r_dim_watched` | dims watched episodes |
| `project_r_recent_searches` | search history |
| `project_r_meta_cache`, `project_r_ts` | anime metadata cache + timestamp |
| `project_r_pending_levelups` | queue of level-ups not yet shown, so the overlay survives a reload |
| `project_r_decree_seen` | "title decree" announcement seen |
| `project_r_notif_dialog_dismissed` | notification opt-in prompt |
| `project_r_friends_toast` | friend-activity toast state |
| `project_r_chat`, `project_r_chat_rules`, `project_r_chat_reacted`, `project_r_chat_quick_reactions` | chat panel, accepted rules, reacted ids, custom reaction slots |
| `project_r_global_chat`, `project_r_global_chat_leader` | global chat open state, cross-tab leader election |
| `project_r_ws_host` | last websocket host that worked |
| `project_r_radio_delay` | radio sync offset |
| `project_r_news_draft` | unsent news editor draft |
| `project_r_xmas_theme`, `project_r_xmas_hint`, `project_r_xmas_snow`, `project_r_xmas_snow_grade`, `project_r_xmas_clip` | Christmas skin state |
| `disable_ads`, `hide_ad_chnage_announcement` | ad toggle and its notice (the key really is spelled `chnage`) |
| `sync_service` | preferred tracker for import/sync, value `mal` or `anilist` |
| `syncId`, `syncDate`, `syncFsa`, `syncOrigin` | sync bookkeeping seen in the capture profile; not referenced by any site bundle, so treat the origin as environmental |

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
