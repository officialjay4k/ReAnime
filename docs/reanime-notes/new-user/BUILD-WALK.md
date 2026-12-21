# A brand-new account, walked through the whole build

The reference's signup is behind a human check we cannot solve from a script, so
the evidence for "what a new member sees" is the recorded capture in this folder
plus one account we created on **our** server and walked through every route.
That account is a fixture: it lives in a throwaway data directory
(`.tmp/newuser-store`, started with `HUMAN_CHECK=off ALLOW_TEST_EMAILS=1`), it is
not in the shared store, and nothing about it is seeded — every page below is the
real empty state a first signup gets.

## What the account starts with

```
GET /api/v1/user/settings  {defaultLang: true, skipIntro: true, skipOutro: true,
  autoNext: true, autoPlay: false, showComments: false, publicWatchlist: false,
  syncPercentage: 80, notifLang: "all", notifFolders: ["PAUSED","PLANNING","WATCHING"],
  hideWatching: false, watchingVisibility: "public", watchlistVisibility: "private",
  notifFriends: true, notifNews: true, friendActivity: true}
GET /api/v1/shop           {wallet: {available: 0, earned: 0, spent: 0}, owned: [], 60 items}
GET /api/v1/user/xp        {level: 1, xp: 0, next: 22, selenite: 0}
```

Two defaults were wrong before this pass and are now honest:

* the signup handler granted **250 Selenite**. The reference's wallet is
  `aura − spent` and its earn table pays 1–2 per action, so currency is earned,
  never handed out. A new account now starts at 0 and the shop says so
  ("Balance: 0", and a claim answers `402 Not enough Selenite`).
* the account was created with a `newcomer` badge. That string does not appear
  anywhere in the reference bundles, so the badge list starts empty.

## Every route, both widths

28 routes × 390 and 1440 = 56 loads, each checked for status, console errors,
failed requests, content length and horizontal overflow:

```
probed 56 | flagged 0
```

One defect turned up in the first run and is fixed: `/watchlist` at 390 was
417 px wide because the toolbar (filter input `w-44` + sort select + list/grid
segmented control) refused to wrap. The toolbar wraps now and the search field
takes the full row on a phone; scroll width is 380 at a 390 viewport, the same
figure the reference produces at that width.

## The empty states, verbatim

| Route | What the member sees |
|---|---|
| `/watchlist` | "0 titles saved. Statuses sync with AniList and MyAnimeList when connected." every folder tab reads 0 |
| `/notifications` | "You are all caught up." |
| `/quests` | daily check-in `STREAK 1 / 7`, Day 1 `◆ 5` … Day 7 `◆ 50`, quests at `0/3` |
| `/xp` | `Level 1 Basic`, `0 / 22 XP`, `Selenite 0 to spend`, `+0 XP so far`, reset countdown |
| `/shop` | `Balance: 0`, `60 items available`, categories 16/25/18/1 |
| `/friends` | `0 of 200 friends`, "Aww, look who has no friends." |
| `/messages` | "No conversations yet. Pick a conversation, or start one." |
| `/continue-watching` | "Nothing in progress. Start watching something and it shows up here." |
| `/leaderboard` | `HALL OF FAME`, "No comments this week yet.", ranks 4–10 `OPEN SLOT` |
| `/profile` | `newcomer`, `Joined December 21, 2026 · today`, cloud sync chip, verify-email prompt |

Screenshots for each of the ten at 1440 are in `docs/parity/newuser/`, plus
`watchlist-390.png` and `shop-zero-1440.png`.
