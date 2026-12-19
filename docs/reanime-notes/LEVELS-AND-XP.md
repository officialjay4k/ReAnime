# Levels, XP, aura and Selenite

Everything here is observed: the site publishes the rules in `/guides/level-system`
and `/guides/selenite`, and the numbers reconcile against the live
`/api/v1/public/{username}/xp` payload and the `/xp` page.

## The curve

Level thresholds follow a closed form, not a hand-written table:

```
xpForLevel(L) = 120·L² + 1880·L − 2000        for 1 ≤ L ≤ 80
xpForLevel(81..99) — does not exist: 80 jumps straight to 100
xpForLevel(100) = 10,916,400
```

Anchors published by the site, all reproduced exactly:

| Level | Threshold | Published as |
|---|---|---|
| 1 | 0 | Basic starts |
| 10 | 28,800 | Bronze |
| 20 | 83,600 | Silver |
| 30 | 162,400 | Gold |
| 40 | 265,200 | Platinum |
| 50 | 392,000 | Emerald |
| 60 | 542,800 | Ruby |
| 70 | 717,600 | Diamond |
| 80 | 916,400 | Radiant |
| 100 | 10,916,400 | the top |

The step per level grows by exactly 240 XP each level
(`cost(L) = 120(L+1)² + 1880(L+1) − 2000 − xpForLevel(L) = 240L + 2000`), so level 2
costs 2,240 and level 80 costs 21,200. The last stretch is flat: **10,000,000 XP**
from 80 to 100, which the guide calls "your bar runs toward 10,000,000", so
`xpForLevel(100) = 916,400 + 10,000,000 = 10,916,400`.

### The two representations, and why they agree

The client never does that arithmetic. It ships the curve already divided by 100
(`chunks/CBqDP2jE`, `c(r)`), which is the form our `xpForLevel` mirrors:

```
xpForLevel(display) = level > 80 ? 0 : level === 80 ? 100_000 : 20 + round(2.4·level)
```

`2.4L + 20` is exactly `(240L + 2000) / 100`, rounded. Cumulative rounding drifts
by up to a couple of units per level but cancels over ten-level spans, so the
published thresholds still reproduce to the digit from the display curve:

| Level | Sum of display costs | ×100 | Published |
|---|---|---|---|
| 2 | 22 | 2,200 | level-1 bar reads `0 / 2,200 XP` |
| 10 | 288 | 28,800 | 28,800 |
| 20 | 836 | 83,600 | 83,600 |
| 50 | 3,920 | 392,000 | 392,000 |
| 80 | 9,164 | 916,400 | 916,400 |
| 100 | 109,164 | 10,916,400 | 10,916,400 |

`tests/xp-curve.test.ts` pins both ends: the per-level costs, the 109,164 total
(our `XP_TO_LEVEL_CAP`), and the 9,999,999 cap on the displayed bar
(`MAX_XP`), which is why the profile bar can only ever fill to 9,999,999 and XP
beyond the level cap is reported separately.

## How the API reports it

`GET /api/v1/public/{username}/xp`:

```json
{"level":23,"maxLevel":100,"xp":1095,"xpIntoLevel":48,"xpLevelCost":75,
 "streakDays":0,"bestStreak":3}
```

The three XP numbers are the real values divided by 100 with integer floor:
`xpForLevel(23) = 104,720` → `1047`, `xpLevelCost(23) = 7,520` → `75`. The `/xp`
page multiplies them back and prints `4,800 / 7,500 XP`, `109,500 XP earned in total`.
Reproduce the display exactly: `floor(f(L)/100)` in the API, `×100` in the UI.

## Tiers

| Tier | Levels | Name colour and motion |
|---|---|---|
| Basic | 1–9 | plain |
| Bronze | 10–19 | bronze |
| Silver | 20–29 | silver |
| Gold | 30–39 | gold |
| Platinum | 40–49 | platinum |
| Emerald | 50–59 | emerald |
| Ruby | 60–69 | ruby |
| Diamond | 70–79 | diamond |
| Radiant | 80 | radiant |

The badge text is `Level {n}` for Basic and `{Tier} rank · Level {n}` for the rest,
so a level 55 user reads "Emerald rank · Level 55". Components: `RankTag`,
`RankedName` (the animated name), `UserBadges`.

## Earning

| Action | XP | Rules |
|---|---|---|
| Watch an episode | +1,000 | once per episode, ever. Needs ≥50% actually played *and* the last 20% reached. Counts in Watch2Gether rooms too. |
| Episodes 9–40 of the day | +200 | first 8 of a UTC day pay full; nothing past 40 |
| Daily streak | +2,000 → +5,000 | +500 per consecutive day, capped at 5,000 (7-day streak). Ticks on the first episode of the day. |
| Finish a series | +5,000 | max 2 per day, once per anime ever. Needs watch history behind it. |
| Comment / post / rate | +500 | ~20 characters minimum. Shared cap 2,000/day. |
| Comment on a community post | +100 | paid out of the same 2,000/day social cap |
| Chat, level 80+ | +100 | first message ≥~20 chars in each 6-hour window (00/06/12/18 UTC), 400/day, on top of other caps |
| At level 80 | ×2 | comments/posts/ratings pay 1,000, community-post comments 200, social cap 4,000 |

Daily caps reset at **00:00 UTC**, not local midnight — the page renders a live
countdown to it. A theoretical perfect day is 31,400 XP (33,800 from level 80);
the guide quotes 326 maxed days as the fastest possible route to level 100.

Does not earn: skipping to the end, marking Completed without history, rewatching,
one-word comments (they post, pay nothing, and pull the YAPPER card stat negative).

## Selenite — the spendable currency

`Selenite = aura − spent`. Aura is lifetime XP-earned social credit and drives the
leaderboard; spending lowers only Selenite, never rank.

| Action | Selenite | Rules |
|---|---|---|
| Add to watchlist | +1 | first time per anime, first 10 adds per UTC day |
| Rate an anime | +1 | first rating per anime, first 10 per day |
| Comment | +1 | no cap, ~20 characters |
| Create a community post | +2 | refunded if the post is deleted |
| Someone likes your comment | +1 | no cap; likes from accounts <3 days old or with no episodes watched do not pay; self-likes excluded |
| Someone upvotes your post | +1 | no cap; new accounts do not count either way |

Wallet shape from `GET /api/v1/shop`: `{"aura":9,"spent":0,"available":9}`.

## XP history and level-ups

- `GET /api/v1/user/xp/history?before=<cursor>` — paged award log, 90-day retention.
  Entries read like "Episode 2 · Lovely ♡ — Less than 50% of it actually played —
  No XP", "Added to watchlist · Attack on Titan Season 3 — +1", "Chess stake — −7".
- `GET /api/v1/user/level-ups` — `{"levels":[]}`, the queue the UI drains to play
  the "Rank Up / Level N Reached" overlay.

## Profile card

Five axes scored as percentiles over a rolling 90-day window — a season report,
not lifetime totals: **GRIND** (hours watched), **BINGE** (mean of the three
biggest days), **STREAK** (live streak, 100 days = perfect), **YAPPER**
(comments that said something), **SUPPORT** (likes/upvotes given).

`GET /api/v1/public/{username}/card` → `{"status":"none","issueNo":0,"issuedAt":""}`.
A member can claim a numbered collectible card once the season suits them;
`POST /api/v1/card/claim` is the claim endpoint.

## Chess stakes

Chess is played for Selenite with a house cut: `GET /api/v1/chess/tables` returns
`houseCutPercent`, `stakeMax`, the rating ladder and recent games with
`prize`, `gained`, `lost`, `net`. The XP page shows the ledger entries
("Chess stake −7", "Chess stake returned +7").

## How our server enforces it

`src/lib/server/xp-award.ts` holds the rules as pure functions; `applyAward` in
`store.ts` writes every decision — paid or refused — to `db().xp_awards`, which
is the ledger the `/api/v1/user/xp` history feed reads. The handlers only supply
facts:

| Handler | Rule |
|---|---|
| `POST /api/v1/watch/progress` | `episodeAward` (once per episode, ≥50% played, 240 s minimum, 8 full + 32 diminished), then `streakAward` on the first paid episode of the UTC day |
| `POST /api/v1/watchlist` / `PATCH` | nothing for the add; `completionAward` when the status turns `Completed` with history behind it |
| `POST /api/v1/comments`, `POST /api/v1/posts` | `socialAward` — 20-character minimum, one shared 20/day cap (40 at level 80) |
| `POST /api/v1/quests/claim` | Selenite only; quests never pay XP |

Refusals are recorded rather than dropped, so the feed reads like the original's
("Less than 50% of it actually played", "Episode already paid", "Streak already
paid today"). A refusal does not consume the award key, so finishing an episode
after a partial save still pays. `tests/xp-award.test.ts` pins the whole table,
including the level-80 doubling and both caps.

### Selenite, enforced the same way

`src/lib/server/aura.ts` mirrors the spend table; `applyAura` writes to
`db().aura_awards` and moves `selenite` and `seleniteEarned` together. Paid by:
first add of an anime to the watchlist (1, ten a day), first rating of an anime
(1, ten a day), a comment of twenty characters or more (1, no cap), a community
post (2), and a like received on a comment (1, once per liker, never self, never
from an account under three days old or with no episodes behind it). Quest
rewards and shop spending write the wallet directly, which is why
`selenite = aura − spent` stays true: earning raises both sides' inputs, spending
raises only `spent`. Verified live: adding and rating one anime moves the wallet
by two, and a second rating of the same anime pays nothing.
