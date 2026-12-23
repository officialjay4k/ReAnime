## Addendum — 2026-12-23 (the week after: deploys, playback, and the audit that stayed open)

The report above ends on 2026-12-19 with the cutover blocked on one credential. It
unblocked, and this addendum records what happened between then and now. Every number
below was re-measured on `78db252`, which is the commit the live worker reports.

### Deployment is no longer a person

`ch.4kun.top` answers with Cloudflare's headers now (`cf-nel`, `no-store` on the API),
not the Vercel trio the cutover page was written against, and `GET
/api/v1/health` returns `build.commit` for the commit being served. The path is:

```
push to main → .github/workflows/ci.yml
  verify: install (frozen lockfile) · lint · typecheck · test · build
  deploy: needs verify, main + push only
          build with ADAPTER=cloudflare → npx wrangler deploy
          → node scripts/verify-deploy.mjs compares the live build.commit to $GITHUB_SHA
```

`verify-deploy.mjs` is the reason a green run means the site is current: it fails the
run when the worker is serving a different commit, which is exactly the failure mode
that used to let main drift ahead and serve HTML naming chunks the asset store had
already dropped. A missing `CLOUDFLARE_API_TOKEN` skips the deploy job with a notice
instead of failing it, because an absent optional secret should not paint the run red.

### What the week added

664 commits, and the shape of them is more useful than the list:

| Theme                     | Commits | What it means                                                                                                  |
| ------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| player, playback, sources | 56      | resume and replay, source ladders, subtitle state, the stall notice, dub-less rows, intent surviving a remount |
| XP and quests             | 35      | the level curve, daily claims, quest rows and their timers                                                     |
| comments                  | 28      | threads, votes both ways, delete-as-placeholder, one popup registry for header/notifications/comments          |
| search and catalogue      | 24      | sort and filter parity, the score ordering tiebreak                                                            |
| accessibility             | 20      | the axe sweep and the fixes it found                                                                           |
| schedule                  | 14      | the week grid, timezones, delayed rows                                                                         |
| rank tags and nameplates  | 13      | the reference's own markup and stylesheet, tier plate, shop preview                                            |
| Christmas                 | 13      | snow, the try-it offer, the frozen-page overlay                                                                |
| notifications             | 11      | the bell, badge counts, Escape handing focus back                                                              |
| shop                      | 6       | plates, cosmetics, the preview drawn with your own name                                                        |
| leaderboard               | 5       | podium, open slots, period and limit refetch                                                                   |
| watch2gether              | 4       | host controls, the hidden host affordance when signed out                                                      |

Playback is the part that took the most work, so it is worth stating plainly what was
wrong: a finished episode replayed its last seconds instead of restarting; switching
servers restarted the episode at 0:00 because the remount read a stale start; the
centre button could pause when the viewer meant to play, because it read `video.paused`
on an element whose play request had just aborted; and under a browser that blocks
autoplay a swap could leave a paused player with no explanation. All four are fixed on
`690d1ec` with a 13-scenario audit green locally and live, plus an 8-scenario matrix
and an 8-scenario edge batch. `docs/parity/playback-verification.md` holds the table
and the two latencies that remain.

### Current verification numbers

| Gate                         | Result on `78db252`                                                 |
| ---------------------------- | ------------------------------------------------------------------- |
| `vitest`                     | 676 tests in 99 files pass                                          |
| `tsc --noEmit`               | 0 errors                                                            |
| `eslint .`                   | 0 errors                                                            |
| Node build                   | exit 0                                                              |
| Cloudflare build             | exit 0, deployed, live build equals the pushed commit               |
| `scripts/audit-pages.mjs`    | 18/18 checks                                                        |
| `scripts/audit-settings.mjs` | 19/19 checks                                                        |
| console sweep                | clean when last recorded on 2026-12-23; **not re-run in this pass** |
| target sizes                 | 0 controls under 44 px across nine routes                           |
| axe (20 routes, 1440)        | 0 critical, 2 serious kept on purpose                               |
| cross-engine smoke           | chromium, firefox, webkit all 200 on seven routes                   |

### The two audit findings that stay open, and why

`docs/parity/ug027-axe-sweep.md` records both:

- `target-size` on the watch page's ten rating-zone halves. The zones are the
  reference's geometry; growing them to 24 px moves the click boundary away from where
  the reference puts it. The keyboard path is intact, so the loss is pointer precision
  only.
- `color-contrast` on `/schedule`'s "Delayed" word, `#6f7683` on the card wash. The
  colour is extracted from the reference's own stylesheet, and the delayed row also
  carries a red strikethrough title, a red time and a DELAYED stamp, so the status is
  not carried by that word alone.

Both are one-line changes if the owner prefers the audit green; the parity screenshots
will show exactly what moved.

One gate could not be re-run honestly here, so it says so instead of claiming green:
`scripts/audit-console.mjs` signs in first, and the local Postgres store holds exactly the two
real accounts (`J5rdyn`, `owner`) whose passwords this session does not have. The earlier
signed-in sweep is recorded clean; the signed-out routes — landing, search, schedule,
community, shop, leaderboard, public profile, anime detail — were swept again today inside
the cross-engine run, with no console error from our own code.

### Cross-engine, honestly

The three engines agree on page heights and node counts. The differences that exist are
not layout: Firefox leaves `content-visibility: auto` subtrees out of `innerText`, so its
text count is lower on `/anime/:id` while the deck renders all thirteen cards once
scrolled into view, and WebKit logs one console line for AniList covers that exist only
as `medium`, which `posterFallback` recovers by retrying without `srcset`. Both are
written up in `docs/parity/ACCESSIBILITY.md`.

### Still different from reanime

Unchanged since the 21st, and each with a documented reason:

- the profile's Christmas freeze card (the reference covers the viewport with winter art;
  we ship the falling snow only);
- the leaderboard's centre column sits ~26 px right, because the shell insets by the
  sidebar while padding stays symmetric — invisible without an overlay;
- the profile radar uses `▾ n` chips where the reference draws `T-0` with a filled
  pentagon;
- a real third podium slot is styled from the sheet's bronze pair, since the reference
  only ever showed the empty slot.

### Completion

The rebuild, the operational path and the documentation are all in this repository at
`78db252`. Nothing in this addendum is waiting on an answer: the open items are choices
recorded with their trade-offs, and the working ones are verified in three engines
against the live host.
