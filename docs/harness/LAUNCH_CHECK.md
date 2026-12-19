# Launch must-haves — evidence from ch.4kun.top

Every check below ran against production with a cache-busting query
(`?v=<timestamp>`) and service workers blocked, because the CDN serves stale
HTML for several minutes after a deploy and will otherwise report old markup.

## API sweep

`QA_USER=owner QA_PASS=<owner> node scripts/qa-actions.mjs`

```
https://ch.4kun.top — 119 calls, 0 failed
```

Covers anon reads, a fresh account's whole journey, owner reads, and the admin
surface. Note the script needs `QA_USER`/`QA_PASS`; without them it reports
401s that look like product bugs and are not.

## Must-haves

| must-have | evidence |
|-----------|----------|
| Core pages | `/` landing (hero, search, suggestions), `/home` catalog 53 `/anime/` links, `/search`, `/schedule`, `/news`, `/community`, `/leaderboard`, `/shop`, `/profile` |
| Auth — login | `POST /auth/login` 200, `GET /user` 200 |
| Auth — signup | `GET /auth/human` → proof-of-work nonce → `POST /auth/human` 200 → `POST /auth/signup` 200 "Account created", session established |
| Auth — signout | `POST /auth/logout` 200, `GET /user` → 401, header button returns to `/` |
| Profiles + pfps | `/@owner` renders 5 images incl. avatar, plus XP/level text |
| XP / level / rank | `GET /user/xp` 200 `{level:{level:1,maxLevel:100,xp:11,...}}`; `GET /user` carries `xp`, `level` |
| Leaderboard | `GET /leaderboard` real rows; podium shows rank 3 as "Open slot" with only two real users, contenders block says "Ranks 4–10 are open"; no horizontal overflow at 390/768/1440 (`docs/parity/prod-leaderboard-{390,768,1440}.png`) |
| Anime comments | `POST /anime/comment` 200 → visible in `GET /anime/:id/comments` → `DELETE /anime/comment/:id` 200 |
| Lists / watchlist | `POST /watchlist` 200 → `GET /watchlist` contains the row; anime page shows "In List" after reload |
| Watch history + progress | `POST /watch/progress {animeId, episodeId, position, duration}` 200 → `GET /watch/continue` returns 1 row |

## Bugs found and fixed while checking

1. **Comment delete/edit always 404.** Unnamed route capture groups are mapped
   positionally to `slug`/`episode`/`username`, but four handlers read
   `ctx.params.id`. Deleting your own comment answered "Comment not found", and
   the admin media/reset-password routes failed the same way. Fixed in
   `a0a0f5f`; delete now returns 200 and the row disappears.
2. **Settings deep links and the visible section could disagree.** The
   scroll-spy tracked the section but never touched the URL. It now replaces the
   path with the active section.

## Settings shape ([177])

Settings is one long page (`SettingsShell.svelte`) with a left nav and a
scroll-spy; `/profile/preferences|sync|security` are entry points that scroll to
their section rather than separate pages, which is the required shape.

## Not verified here

- The five device prefs that only the player consumes (`autoPlay`, `autoNext`,
  `skipIntro`, `skipOutro`, `preferDub`) are written but never read — see
  DECISIONS.md. The player files belong to the streaming lane.
