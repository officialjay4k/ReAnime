# reanime.cz — reverse-engineering notes

Everything here was observed from the live site while logged in (throwaway
account), from the JS/CSS it ships, and from its own published guides. No
credentials are recorded anywhere in this repository.

Start with the piece you need:

| File | What it answers |
|---|---|
| `ARCHITECTURE.md` | the big picture: data sources, layers, how a page gets its data |
| `ROUTES.md` | all 44 routes, the shared shell calls, and what each page adds |
| `ENDPOINTS.md` | endpoint catalogue with payload shapes (plus a 157-path appendix) |
| `LEVELS-AND-XP.md` | the XP curve, XP sources, caps, streak, Selenite, aura, profile card |
| `RANK-TIERS.md` | the ten tiers with their literal colours, badges and trophy art |
| `REALTIME.md` | the websocket protocol, chat frames, presence, party rooms |
| `WATCH-AND-PLAYER.md` | stream resolver, thumbnails, comments API, player and subtitle menu |
| `SHOP-AND-CURRENCY.md` | shop payload, 65 items, drops, wallet, cosmetics |
| `SOCIAL.md` | community, comments, notifications, friends, profiles, leaderboard |
| `ANIME-DETAIL-AND-SEARCH.md` | the detail record, episodes, rating, search facets |
| `MODERATION.md` | strikes, automod, risk gate, purges, guideline versioning |
| `EXTRAS.md` | chess, Watch2Gether, radio, chat, skip markers, seasonal theme |
| `AUTH-AND-ERRORS.md` | login contract, sessions, verification gate, error shapes |
| `INFRA.md` | hosts, headers, cookies, 38 localStorage keys, SW, PWA, SEO, analytics |
| `DESIGN-TOKENS.md` | palette, type scale, radii, spacing, elevation, motion |
| `UI-STRINGS.txt` | 9,139 UI strings copied verbatim from the bundle |
| `COMPONENT-*.md` | per-component notes from earlier runs |
| `COVERAGE.md` | what has been covered and what is still unknown |

## The three findings that matter most for our build

1. **The level curve is a formula**, not a table: `xpForLevel(L) = 120L² + 1880L −
   2000`, with a flat 10,000,000 from 80 to 100. It reproduces every published
   tier anchor and the live API to the digit.
2. **Selenite is a ledger over aura**, not a separate economy: `Selenite = aura −
   spent`, earned by participating, spent on permanent cosmetics.
3. **The client is one bundle for everyone.** The whole moderator panel, the AI
   automod and the risk gate ship to normal users and are hidden by role, which is
   why the endpoint list is so much larger than the public feature set.
