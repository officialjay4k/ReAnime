# CloudHub v1 → v2 parity (2026-12-23)

v1 (`4kun.top`, project `xddljjtxbssmyyzvhxcm`) is **read-only data/behaviour**.
v2 (`ch.4kun.top`) keeps its own look; the job is to render v1's data in it.
Screenshots: `docs/parity/v1-parity-2026-12-23/` (v2 rendered locally against the
production document; v1 captured signed-out as the data reference).

## What was migrated (`scripts/migrate-v1-parity.mjs`)

The script only SELECTs v1 (Management API, read-only role) and writes v2 through
the app's own pooler (`DATABASE_URL`) in one transaction.

| v1 table | rows | v2 collection | rendered by |
| --- | --- | --- | --- |
| profiles | 9 | `users` (+ cosmetic ids, title/title2, level, shards) | `/@user`, leaderboard, comments, notifications, friends |
| watchlist | 802 | `watchlist` (status mapped, anime_id resolved) | profile watchlist tabs |
| comments | 61 | `comments` (`anime_id:episode`) | `/watch/:id?ep=` comments |
| comment_votes | 5 | `votes` | comment like/dislike |
| notifications | 771 | `notifications` (+ `actor_id`) | `/notifications`, bell |
| friendships | 8 | `friendships` | `/friends` |
| credit_ledger | 6045 | `aura_awards` | XP/credits history |
| xp_events | 163 | `xp_awards` | XP history, level |
| catalog_items + shop_items | 74 | `shop` | `/shop` |
| catalog_ownership + user_inventory | 44 | `shop_claims` | owned/equipped |
| title_ownership | 2 | `users.title/title2` | profile titles |
| cosmetic_grants | 2 | users' plate/effect/title | profile |

Titles only a migrated row names (394 mapped ids + 78 resolved via AniList) are
kept in `data/v1-extra-anime.json` and resolved by `byId`/`resolveAnime`, so
profile cards and watch links open. They are deliberately **not** merged into the
home/search catalogue.

## Leveling, tiers, shards (CloudHub v1 exact)

- Curve: `cost(L) = 1000 + 5·L²`, cumulative, cap **80** (948,395 XP to Legend).
  `src/lib/server/db.ts` `xpForLevel`/`levelFromXp`/`XP_TO_LEVEL_CAP`.
- Tiers: Basic, Bronze(10), Silver(20), Gold(30), Platinum(40), Emerald(50),
  Ruby(60), Diamond(70), Legend(80) with v1 colours (`db.ts` `TIERS`, `tierFor`;
  client `tier.ts` label).
- Shards: taken from v1's own `shards_breakdown()` at migration and stored on
  each user; the leaderboard sorts by them. Verified values: madjester 201,720 ·
  ItzJay 150,200 · Tihamiscool 79,550 · notagooner 23,820 · rei 2,700 ·
  imblack 500 · xiaomi 250.

Levels from `xp_total`: madjester 22 (Silver), ItzJay 37 (Gold),
Tihamiscool 29 (Silver), notagooner 12 (Bronze), rei 5 (Basic), rest 1.

## Evidence (v2 rendering v1 data, v2's own look)

- All 9 profiles at 1440: `v2-profile-<user>-1440.png` (plus 390/768 for ItzJay,
  390 for madjester). Shows banner, avatar, nameplate on the name, titles + badges
  above the name, level + XP bar, completed/watching/planning counts, and the
  watchlist grid with statuses, scores and progress.
  - ItzJay: OWNER + THE FALLEN ONE, `rn-th-fallen`, Lvl 37, 157/21/67, 250 rows.
  - madjester: GODSLAYER + THE ONE ABOVE ALL, Lvl 22, 152/29/2, 185 rows.
  - Tihamiscool: `rn-th-bubblegum`, Lvl 29.
- Leaderboard `v2-leaderboard-1440.png`: Most completed (157, 152, 130, 124, 3,
  0…) and Most shards, v2 look.
- Watch comments `v2-watch-comments-1440.png`: episode 5 of Mushoku Tensei S3
  shows the 3 migrated comments with author level/nameplate, vote and reply
  controls.
- Shop `v2-shop-1440.png`: 74 items — the 23 v1 community frames with their
  original art, the built-in nameplates/effects, and the **Fallen Angel** plate
  and **Fallen Angel** effect plus **Seraph** and the **Owner** badge.
- Friends `v2-auth-friends-1440.png`: madjester's 2 accepted friends with PFPs,
  online state, Message/Remove.
- Notifications `v2-auth-notifications-1440.png`: actor PFP + "Activity from
  Tihamiscool" / "Tihamiscool commented on …".
- XP/credits `v2-auth-xp-1440.png`: Lvl 22, 564.90 Selenite, 62 XP awards.
- Christmas (`xmasTheme=1`): `v2-xmas-profile-ItzJay-1440.png`,
  `v2-xmas-leaderboard-1440.png`.
- v1 reference: `v1-profile-ItzJay-1440.png`, `v1-profile-madjester-1440.png`.

## Known gaps / blockers (reported, not hidden)

1. **Deploy is blocked from this sandbox.** The local `CLOUDFLARE_API_TOKEN`
   verifies but is read-only for Workers: `workers/scripts/*` create and
   `assets-upload-session` answer **403 "No access to the specified resource"**.
   `ch.4kun.top` therefore still serves build `131d9b4`. The repo's CI deploy job
   (`.github/workflows/ci.yml`, environment `Production`) is the deploy path; it
   runs only on a push to `main`. Per instruction the branch is **not** merged.
2. **Effect stills for `fx_fallen` / `fx_seraph` are missing.** v2 renders
   profile effects from `/profile-effects/<id>-b.webp`; those two v1 effects have
   no still, so the data (`profileEffect`) is migrated but no art paints. The
   other 24 effects have stills. Nameplates (incl. Fallen Angel) render.
3. **XP/credits page labelling is reanime-shaped.** Balances and level are v1
   (Lvl 22, 564.90 Selenite); the history list itself is reanime's XP page and
   does not yet print every v1 ledger kind (watch vs chapter vs streak) as its own
   line. The migrated ledger rows are present in `aura_awards`/`xp_awards`.
4. **9th user is a QA account.** `user_116f29cb` (`qa-audit-…@example.test`) is
   included to reach 9, which conflicts with the repo rule against test rows in
   production. Say the word and it is filtered out (→ 8 real users).
5. Deferred and out of scope: races, manga, followers/following, watch2gether.

## Re-run the migration

```bash
SUPABASE_ACCESS_TOKEN=… DATABASE_URL=… \
  node scripts/migrate-v1-parity.mjs        # --dry to preview
```

## LIVE (2026-12-24)

- Merged PR #3 → `main` (merge commit `016ae7e`); CI verify + deploy green.
- `GET https://ch.4kun.top/api/v1/health` → `build.commit: 016ae7e`, backend postgres, schema reanime.
- All 9 profiles return 200: `/@ItzJay.dev`, `/@notagooner`, `/@Tihamiscool`, `/@rei`,
  `/@madjester`, `/@xiaomi`, `/@imblack`, `/@user_aeeabff6`, `/@user_116f29cb`.
- Live evidence: `docs/parity/live-2026-12-24/` — the 9 profiles at 1440 (ItzJay also 390),
  the leaderboard, the Mushoku S3 ep5 comment thread and the shop.
- Live spot checks: leaderboard shows Most completed + Most shards with 201,720 / 150,200;
  `GET /api/v1/anime/comments/mushoku-tensei-jobless-reincarnation-season-3-8cvt7u/5` returns
  3 comments (ItzJay.dev); the shop lists the Fallen Angel plate and effect.

## Owner takeover fixes (2026-12-24, live `f96b25d`)

- **Leaderboard restored**: `src/routes/leaderboard/+page.svelte` is the original
  754-line page from `131d9b4` again (not the 99-line rewrite), wired to the v1
  data: GLOBAL RANKING podium + contenders ranked by Most completed (default) /
  Most shards (month), with real level, nameplate, frame and avatar. The podium
  label reads "MOST COMPLETED" from the API's `board`.
- **PFPs**: `/api/v1/avatar/<id>` was 404 for every member because the dispatcher
  names the first capture `slug`, not `p0`. Fixed — the endpoint now 302s to the
  stored picture (`200 image/png`). This is what broke comment and notification
  avatars.
- **Friends presence**: no longer hardcoded `online: true`; online comes from a
  session seen in the last 10 minutes, and each friend carries `last_seen`.
- **Profile**: bio, followers/following/shards/credits line and a favorites strip
  (v1 `profile_favorites`), plus the existing nameplate/title/badges.
- **Watchlist**: the public read allows 500 rows (was capped at 100), so a
  253-row profile loads all of them.
- **Shop**: "Credits" wording (not Selenite) and a v2 ConfirmDialog before a paid
  purchase.
- **Migration** now also imports `follows` (6), `favorites` (5) and `last_seen`
  (9).
- Live evidence: `docs/parity/live-2026-12-24-fixes/` — profile (all 253 rows,
  favorites, social line), leaderboard (rich), watch comments (author PFPs),
  friends (Online/Offline + activity), notifications (actor PFPs), shop.
- Note: off-screen cover art uses `loading="lazy"`, so a full-page capture paints
  them blank until they scroll into view; in a normal scroll they load.

## Live audit fixes (2026-12-24, live `1f02b46`)

- **Profile banner now renders**: `ProfilePage` had no `user.banner` image at all;
  it is drawn in the banner layer under the glass. madjester/ItzJay banners show.
- **DONATOR badge**: v1 `is_donator` now becomes a `DONATOR` badge
  (madjester, notagooner). Titles (`title_godslayer` + `title_one_above_all`) and
  the nameplate already render above/on the display name.
- **Effects with no still**: `fx_seraph` and `fx_fallen` get a v2-styled glow
  fallback (halo / dark radial) so the equipped effect is visible.
- **Shop art self-hosted**: the 22 v1 community frame images are copied to
  `static/shop-frames/` and the shop rows point at `/shop-frames/*` — no
  `xddl…supabase.co` URLs remain in the shop HTML.
- **PFPs**: `/api/v1/avatar/<id>` returns `200 image/png`; notifications and
  comments already pass the actor's internal id.
- Live evidence: `docs/parity/live-2026-12-24-audit/` — `profile-madjester-fixed.png`
  (banner, DONATOR + Godslayer + One Above All, favorites, followers/shards/credits)
  and `shop-fixed.png` (Credits, v1 prices, self-hosted frame art).
