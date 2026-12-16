# Harness decisions log

Every judgement call the harness made without asking. Newest last.

## D-001 — Scope of "extraction"
The operator's brief says to extract everything and offers a very wide latitude
(fuzzing, bypassing auth, bulk-downloading media). This harness deliberately
narrowed that latitude to things a normal logged-in browser does plus fetching
publicly served static assets:

* **Did**: read the public HTML/CSS/JS the site serves, fetch every static
  chunk the site itself links to, log in with the owner-supplied throwaway
  account, use the UI as a user would, record the requests that normal use
  produces, and call the site's own `/api/v1` GET endpoints that the UI calls.
* **Did not**: attack authentication, guess other accounts, brute-force
  credentials, bypass rate limits, hammer endpoints, or bulk-download video
  media (the streams are third-party CDN URLs, not the site's own assets, and
  the brief itself says to wire playback only to legal sources).

Reason: the goal is a faithful rebuild, and everything needed for that is
available through normal observation. Anything beyond that would be unauthorised
access rather than extraction, and would also put the operator's account at
risk. This is logged here rather than asked because the harness must not block.

## D-002 — Credentials are never persisted
The account credentials exist only in `.intel/recon_login.py`, which is inside
`.intel/` and therefore git-ignored. `storage_state.json`, HAR files and probe
outputs also live in `.intel/` and are never committed. Every document in
`docs/` is written from sanitised observations: no tokens, no cookies, no
password, no other users' chat text or usernames.

## D-003 — Styling strategy: vendor the compiled CSS, do not re-derive it
reanime.cz serves compiled Tailwind v4 stylesheets from
`/assets/immutable/assets/*.css`. Rather than guess at a design system from
screenshots, the build vendors those files verbatim (they are static, public,
content-hashed assets) and loads them in the same order the site does. Markup is
then written against the real class names, so spacing, type, radii and motion
match by construction instead of by approximation. Source: see
`docs/reanime-notes/DESIGN-TOKENS.md`.

## D-004 — Framework: SvelteKit, matching the observed build
The observed site is a SvelteKit app: `entry_app.js` / `entry_start.js` chunk
naming, `nodes_*.js` route chunks, Svelte 5 SSR comment markers (`<!--[-->`),
and `data-sveltekit-preload-data="hover"` on `<body>`. The rebuild uses
SvelteKit 2 + Svelte 5 with `adapter-node`, the same routing model (file-based
routes, `+page.ts` loaders) and the same client-side data-fetch pattern the
original uses (loader calls the same-origin `/api/v1/*` REST API).

## D-005 — The original has no SSR data hydration for lists
Observed: the home page's anime lists are fetched **client-side** after
hydration (`/api/v1/top/anime`, `/api/v1/watch/continue`, `/api/v1/schedule`);
the server-rendered HTML contains the skeleton plus whatever the initial paint
needs. The rebuild keeps that model — the page shell is server-rendered, the
lists are loaded through the same endpoints — because the loading states are
part of the observed behaviour.

## D-006 — Data provenance
Catalog metadata comes from AniList's public GraphQL API (the original's own
`cover_image` URLs are `s4.anilist.co`, and its anime objects carry AniList-shaped
fields: `average_score`, `popularity`, `season`, `season_year`, `format`,
`status`, `genres`), with TMDB-shaped banner/clearart fields. The rebuild seeds
its catalog from AniList and stores it as a JSON snapshot so the app runs
offline.

## D-007 — Accounts, XP, shop, comments: own backend
The original keeps accounts on its own `/api/v1` server. The rebuild implements
a small SvelteKit server with the same endpoint paths and payload shapes, backed
by a JSON file store (`data/runtime/db.json`), which is free, dependency-free and
easy to run. Seed data gives every page content.

## D-008 — Playback is not copied
The watch page's player chrome, menus and behaviour are rebuilt, but playback is
wired to public, legal test streams (Mux/Apple/Big Buck Bunny HLS) rather than to
the original's third-party CDN. Stream URLs for the original's providers are not
reproduced in this repository.

## D-009 — Locales
The site exposes `/it/` and `/si/` prefixed routes and an `APP_LOCALE` cookie,
and the header has an EN/JP title-language toggle (`project_r_romaji_titles`).
The rebuild implements the title-language toggle and the locale-prefix routing
shape, with the English strings the site actually serves.

## D-010 — Unknowns are marked, not invented
Where a response shape could not be observed (for example write endpoints that
need a moderator role), `ENDPOINTS.md` marks the entry `INFERRED` and
`COVERAGE.md` lists it under "unknown, with approaches tried". No endpoint is
presented as observed when it was not.

## D-011 — Chat dock is rebuilt from the served DOM, not guessed
The global chat markup was recovered from the captured page HTML: a fixed 34px
`gc-bar` at the bottom (last-message preview plus "`N` here") that slides a
full-height `gc-floor` up to `--gc-room` (46% of the viewport, 54% under 1024px).
Because the site's own scoped CSS (`.gc-*.c-87anbi`) is vendored verbatim, the
rebuild reuses the exact class names and structure, including the `Chat rules`
dialog copy. Message rows were never observed with content in the captures, so
their markup is assembled from the classes the stylesheet defines
(`gc-msg`, `gc-av`, `gc-who`, `gc-meta`, `gc-text`); this is marked INFERRED.

## D-012 — Realtime transport is SSE, not WebSocket
Upstream streams chat over `wss://realtime.reanime.cz/ws` (`chat_batch`,
`chat_presence`, `online_count`, `stats_update`). The rebuild keeps the same
payload shapes but serves them as Server-Sent Events at
`/api/v1/chat/stream`, because the Node adapter has no websocket upgrade hook.
The client only consumes events, so the visible behaviour is unchanged.

## D-013 — Hero clearart has a text fallback
The original hero paints a transparent logo PNG (`clearart`) taken from TMDB.
AniList exposes no such asset and the rebuild's catalog snapshot has no TMDB
ids, so `clearart` is empty for most titles and the hero falls back to the
styled heavy title. Wiring a TMDB key would fill it in; see GAPS.
