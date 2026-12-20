# PORT_PLAN — v1 player → v2 (`player-v1-port`)

Status: **approved; batches 1–5 landed on `player-v1-port`.** Deploy is blocked on a
write-scoped Cloudflare token — see `docs/harness/DECISIONS.md`.
Branch: `player-v1-port` (cut from `cf-migration` @ `d99b309`).
Flag: `player_v1` (wrangler var, default `on` in preview, `off` on the live domain until parity passes).
Deploy: Cloudflare only (`ADAPTER=cloudflare npm run build` → `wrangler deploy`, Worker `cloudhubv2-app`, `ch.4kun.top`).

> **Note on the brief:** `/workspace/project/V1_PLAYER_PORT.md` does not exist in this
> workspace (checked `/workspace/project` and the whole filesystem). This plan is
> reconstructed from the v1 repository itself (`officialjay4k/CloudHub-OpenTesting`,
> cloned read-only to `/workspace/project/.v1ref/v1`) plus the instructions in the
> task message. If a different plan exists elsewhere, point me at it and I will
> re-cut this document before starting.

---

## 1. What is being ported (scope)

Three things, exactly:

1. **Player** — the v1 watch player: Artplayer 5.4 host, hls.js pipeline, libass subtitle
   renderer, glass chrome (top bar, transport, menus, skip pill, gestures, keyboard, PiP, cast,
   fullscreen, speed, subtitle menu, autoplay / auto-next / auto-skip toggles).
2. **HD** — the v1 quality path: `qualityLevels` derived from the HLS manifest, the
   Auto/1080p/720p menu, `maxHeight` capping, `LEVEL_SWITCHED` tracking, plus the
   server/provider picker that feeds the player (v1 provider race → our HD-1/2/3 sources).
3. **Progress / continue-watching** — save + resume semantics from v1 (`saveProgress`,
   30 s throttle, immediate flush on hide/unload, "never write 0 over a resume") and the v1
   continue-watching rail/cards look, fed by our own store.

Everything else in v1 stays in v1.

## 2. Architecture decision: React island, not a Svelte rewrite

v1 is **React 19 + Vite**; v2 is **SvelteKit**. The player is 1832 lines of hooks, refs and
imperative Artplayer wiring. Rewriting it in Svelte would be a remake, which this repo's
standing rule forbids ("the clone must be extracted, not reinterpreted").

**Chosen: vendor the v1 component and mount it as a React island inside SvelteKit.**

- `src/lib/player-v1/PlayerIsland.svelte` creates a React root on mount, renders
  `<VideoPlayer … />` with props from Svelte, and tears it down on destroy.
- React/ReactDOM are **lazy-imported** only when the flag is on and only on the watch route,
  so no other page pays for them (~45 kB gzip on that chunk alone).
- The existing Svelte player stays in the tree as the flag-off path, so rollback is a
  var flip + deploy, no revert.

Rejected alternatives:

| Option | Why not |
| --- | --- |
| Rewrite the player in Svelte | Remake, not port; guarantees drift from the reference chrome and motion. |
| Keep our Svelte player, restyle it | Same problem; the brief asks for the v1 player, not a look-alike. |
| iframe the v1 site | v1 runtime calls are forbidden; also drags in v1 auth/data. |

## 3. Files

### 3.1 Copied from v1 (source of truth: `/workspace/project/.v1ref/v1`)

| v1 file | lines | destination | edits on the way in |
| --- | --- | --- | --- |
| `src/components/VideoPlayer.tsx` | 1832 | `src/lib/player-v1/VideoPlayer.tsx` | remove `supabase`, `invalidateOwnProfile`, `ScreenshotTray` imports and their 3 call sites (profile `sub_settings` write, `<ScreenshotTray>` render, Camera button); remove the `partySync` effect body (prop kept but inert); replace `loadPlayerLibs` CDN plugin URL with our own origin (§3.3) |
| `src/components/GlassSlider.tsx` | 78 | `src/lib/player-v1/GlassSlider.tsx` | verbatim |
| `src/lib/playerLibs.ts` | 67 | `src/lib/player-v1/playerLibs.ts` | libass plugin URL → our origin; hls.js/Artplayer stay on jsdelivr (same versions we already ship) |
| `src/styles/liquid.css` | 1640 | `src/lib/player-v1/liquid.css` | drop `@tailwind` directives, move `:root` custom props onto `.player-v1`, prefix every selector with `.player-v1` |
| `src/styles/stream-glass.css` | 902 | `src/lib/player-v1/stream-glass.css` | same scoping pass |

The two CSS files are the "liquid glass" look; scoping is mechanical but must be verified
class-by-class because ~250 selectors reference each other (`--glass-*` vars, `[data-*]`
states). A PostCSS pass will do the prefixing, then a visual diff against v1 screenshots.

### 3.2 New files in v2

| file | purpose |
| --- | --- |
| `src/lib/player-v1/PlayerIsland.svelte` | React root lifecycle; prop bridge; exposes `play/pause/seek/getCurrentTime` to Svelte |
| `src/lib/player-v1/stream.ts` | trimmed port of v1 `player-service.ts`: provider race with per-provider deadlines + circuit breaker, HLS pick, subtitle mapping, chapter extraction. Talks to **our** resolver, no Supabase, no AniList calls |
| `src/lib/player-v1/adapt.ts` | maps our `/api/v1/stream/resolve` payload → v1 `PlaybackData` + `Episode` shapes |
| `src/lib/player-v1/progress.ts` | v1 save/resume semantics on top of our `/api/v1/watch/progress` |
| `src/lib/components/ContinueWatchingV1.svelte` | port of `ContinueWatchingRail.tsx` + `ContinueWatchingCards.tsx`, same markup/classes, data from `/api/v1/watch/continue` |
| `static/libass/*` | vendored `libass-wasm@4.1.0` worker/wasm + `artplayer-plugin-libass.legacy.js` (see §3.3) |
| `docs/parity/player-v1.md` | side-by-side evidence, control matrix, known deltas |

### 3.3 Third-party assets that must be self-hosted

v1 loads the libass plugin from `https://flixcloud.cc/artplayer-new/artplayer-plugin-libass.legacy.js`
and the worker/wasm from jsdelivr at runtime. Both are runtime dependencies on hosts we do not
control, and one is a v1-adjacent host. Plan: vendor the pinned files into `static/libass/`
(`libass-wasm@4.1.0`: `subtitles-octopus-worker.js`, `subtitles-octopus-worker.wasm`,
`default.woff2` fallback) and the plugin, and point `playerLibs.ts` at `/libass/…`.
If a file cannot be vendored, the player falls back to the native `<track>` renderer that
our current player already uses — logged as a delta, not a blocker.

### 3.4 Wiring

- `wrangler.toml`: `PLAYER_V1 = "on"` in `[vars]` (next to `SUPABASE_TABLE` / `ANIVEXA_API_URL`).
- `src/hooks.server.ts`: read `env.PLAYER_V1` beside the existing `setAnivexaBase`/`setStreamSecret` block and hand it to the watch load.
- `src/routes/watch/[id]/+page.svelte`: `{#if data.playerV1}<PlayerIsland/> {:else}<Player/>` — the current player remains the fallback.
- `src/routes/watch/[id]/+page.ts`: pass `resumeAt`, `intro`, `outro`, `subtitles`, `sources`, `progress`.

## 4. Endpoints and data shapes

### 4.1 Already present in v2 (no backend work)

| endpoint | shape | used for |
| --- | --- | --- |
| `GET /api/v1/stream/resolve?anime=&ep=&lang=` | `{ ok, provider, sources: [{ id, provider, server, label, type, language, url, origin, subtitles[], thumbnails?, intro?, outro?, chapters? }] }` | episode sources (HD-1/2/3), subs, chapters, intro/outro |
| `GET /api/v1/stream/manifest?u=` | HLS manifest through the signed relay | playback |
| `GET /api/v1/stream/subtitle?u=` | subtitle bytes | libass + native tracks |
| `POST /api/v1/watch/progress` | `{ animeId, episodeId, currentTime, duration, server, language }` → progress row | save |
| `GET /api/v1/watch/continue?limit=` | `{ data: [{ anime, animeId, continueId, episodeId, language, server, currentTime, duration, lastUpdated, progress }] }` | continue-watching rail |
| `GET /api/v1/skip-times?mal=&ep=&duration=` | `{ intro:{start,end}, outro:{start,end}, source }` | skip pill fallback |

Our resolver already calls the v1 backend route verbatim —
`${base()}/watch/${provider}/${anilistId}/${language}/${provider}-${ep}` — so
`cloudhubv2-anivexa` is already serving the v1 contract.

### 4.2 Adapter mapping (v1 prop ← our payload)

| v1 prop | source |
| --- | --- |
| `streamUrl` | `sources[i].url` (through `/api/v1/stream/manifest` when the origin needs the relay) |
| `isMp4` | `sources[i].type === 'mp4'` |
| `audio` | `language` (`sub` / `dub`) |
| `subtitles[]` | `sources[i].subtitles` → `{ url, label, lang }` (ASS kept as ASS for libass) |
| `intro` / `outro` | `sources[i].intro` / `outro`, else `/api/v1/skip-times` |
| `initialTime` | progress row for (anime, ep) |
| `onProgress(time, immediate)` | `POST /api/v1/watch/progress` with the 30 s throttle + unload flush |
| `onEnded` | mark episode watched, auto-next if enabled |
| `maxHeight` | guest cap (1080 signed-in, 720 guest) |

### 4.3 `cloudhubv2-anivexa` work (only if the checks fail)

Two checks before coding against it, both read-only:

1. `GET /watch/{provider}/{id}/{audio}/{provider}-{ep}` returns `chapters[]` and
   `streams[].subtitles[]` for anikoto/reanime/kaa. Our client types say it does; verify live.
2. Subtitle passthrough preserves **ASS** for libass (our relay must not force VTT).

If either fails, the fix is a small additive route in the worker — no v1 data, no v1 writes,
no v1 runtime calls. If the worker source is not in this repo (it is a separate deployment),
the fallback is to satisfy libass from our relay as-is and log the delta.

## 5. Explicit exclusions (not ported, not stubbed, not called)

- **Party sync** — `partySync` prop kept but inert; no websocket, no `sendSync`.
- **`/media`, `/upload`, screenshot tray** — dropped; the Camera button is removed.
- **Font / subtitle-style editor** — the v1 settings drawer's font picker, colour, background
  and the `profiles.sub_settings` write are dropped. Subtitle size/timing remain (they are
  client-side only, already in localStorage).
- **Share control** — removed.
- **v1 badges, previews, catalog, episode metadata fetches** (`/episodes/...`, AniList
  metadata, `fetchEpisodes`) — we feed the rail from our own catalog.
- **v1 auth, v1 data, v1 rebrand** — no Supabase client, no v1 session, no v1 profile reads.
  Our cookie session only.
- **v1 runtime calls** — nothing on `cloudhub-anivexa` is called from the browser or the
  Worker at runtime; it is read-only source for the port.

## 6. Risks

| risk | mitigation |
| --- | --- |
| CSS scoping breaks the glass look (2542 lines, `--glass-*` vars) | PostCSS prefix pass + per-selector visual diff at 390/768/1440/1920 before merge |
| React island adds weight to the watch route | lazy import behind the flag; measure chunk size in the build output; abort if the route budget is exceeded |
| libass assets third-party | vendor into `static/`; native `<track>` fallback if vendoring fails |
| Two players in the tree drift | flag-off path stays the current player; delete it only after parity sign-off |
| v1 code assumes Supabase-typed props | adapter module is the only boundary; `tsc` must pass with `any` confined to `adapt.ts` |

## 7. Verification (definition of done)

1. `npx svelte-check`, `npm test`, `ADAPTER=cloudflare npm run build` clean.
2. Deploy with the flag on; `curl -I https://ch.4kun.top` → `server: cloudflare`.
3. Real-user e2e on `ch.4kun.top` with a fresh account: signup → play 300 s (no stalls, no
   "Resolving…", no flicker) → play/pause, volume drag, seek hover + drag preview, keyboard
   (space/←/→/m/f), PiP, settings, quality (HD) switch, subtitle switch, skip intro/outro,
   autoplay/auto-next toggles, next episode, resume after reload, continue-watching card.
4. Parity screenshots at 390/768/1440/1920 in `docs/parity/player-v1/`.
5. Flag off → current player still works (rollback proof).
6. Probe accounts created by testing are deleted; no seeded rows.

## 8. Open items carried in from the previous task

- **Probe account cleanup is blocked.** The two accounts from the last run
  (`probe4y3sh@mailinator.com`, `probe5buly@mailinator.com`) are still in the production
  store. The purge needs the Supabase service key, which lived only in `/tmp/svc.key` and was
  lost when the sandbox restarted. Either re-supply the key or point me at an admin route and
  I will remove them. They are inert (no content, no sessions in use) but they must go before
  the next report.
- The last full e2e run (third) was interrupted by the sandbox restart; its log is gone. The
  results that survived are in §7 of the previous report and in the second run's log
  (17/20, with the two skip checks failing only because auto-skip is on by default, and the
  drag-preview check fixed afterwards and verified `display:block` at every drag sample).

---

---

## 8. Batches landed

| Batch | Commit | What it contains |
| --- | --- | --- |
| 1 assets | prior | `liquid.css`, `stream-glass.css`, `playerLibs.ts` |
| 2 island | prior | `VideoPlayer.tsx`, `GlassSlider.tsx`, `adapt.ts`, `PlayerIsland.svelte`, flag gate |
| 3 HD | prior | manifest-derived `qualityLevels`, Auto/rendition menu, level tracking |
| 4 progress | `c95b1ea` | `progress.ts` (30 s throttle, pause flush, no 0-over-resume), `ContinueWatchingV1.svelte`, watch-page wiring |
| 5 parity | this commit | parity audit at 390/768/1440/1920, keyboard matrix, axe (0 violations after three `aria-label`s), reduced motion, `docs/parity/PLAYER-V1-PORT.md` |

Deploy state: `ADAPTER=cloudflare npm run build` is green and the build runs under
`wrangler dev --local` with the island mounted. `wrangler deploy` is refused by the
read-only Cloudflare token in this environment; the exact command and the required
scopes are in `docs/harness/DECISIONS.md`.
