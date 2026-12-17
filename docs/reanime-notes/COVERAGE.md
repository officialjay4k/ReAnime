# Coverage

What was exercised against `reanime.cz`, what the rebuild covers, and what stayed
out of reach. Everything was captured with a throwaway account whose only role is
`User` (no moderator or admin surfaces).

## Routes

| Route | States captured | Rebuilt | Parity shot |
|---|---|---|---|
| `/` landing | logged out | yes (redirect to `/home` when signed in) | `shots/*-landing*` |
| `/home` | logged in, empty continue-watching | yes | `shots/local-home-auth-1440.png` |
| `/search` | empty query, results, filtered | yes | `shots/local-search-1440.png` |
| `/anime/[slug]` | detail, ratings, recommendations | yes | `shots/local-anime-1440.png` |
| `/watch/[slug]/[ep]` | playing, paused, server menu, subtitle menu, mobile | yes | `shots/local-watch-1440.png` |
| `/schedule` | this week, next week, timezone shift | yes | `shots/local-schedule-1440.png` |
| `/news` | list, pagination | yes | `shots/local-news-1440.png` |
| `/news/[slug]` | article, comments | yes | — |
| `/community` | default, sorted, categories, pinned rail, media posts, anime tags, composer, Load More pagination, thread view | yes (390/768/1440) | `shots/local-community-1440.png`, `-768.png`, `-390.png` |
| `/watch2gether` | room list, empty | yes | — |
| `/watch2gether/[id]` | room with playback state | partial (local playback sync) | — |
| `/profile` | own profile, other profile | yes | — |
| `/profile/preferences` | account card, all toggles, sync, security — one sectioned page | yes | `shots/local-prefs-1440.png`, `-390`, `-768` |
| `/profile/sync` | unlinked, linked | yes (section, 307 from old path) | `shots/local-sync-1440.png` |
| `/profile/security` | password form | yes (section, 307 from old path) | `shots/local-security-1440.png` |
| `/shop` | all categories, rarity preview | yes | — |
| `/notifications` | three folders, empty folder | yes | `shots/local-notifications-1440.png` |
| `/friends` | friends, requests, empty | yes | — |
| `/messages` | thread list, empty thread | yes | — |
| `/quests` | daily/weekly, claimed | yes | — |
| `/leaderboard` | xp + level | yes | — |
| `/requests`, `/guides`, `/support`, `/guidelines`, `/privacy`, `/terms`, `/status` | static | yes | — |
| `/chess` | tables, queue | shell only | — |
| `/random`, `/parties` | redirect | yes | — |

Viewports captured and re-shot: 390, 768, 1440, 1920. Cold and warm cache.

## Actions

Signed in/out, searched, filtered, opened an anime, played an episode, switched
server/quality/subtitle, seeked, changed preferences, edited profile, saved sync
settings, changed password form (no submit), posted a comment and liked one, voted
on a community post, opened notifications and marked them read, added a friend,
sent a message, claimed a quest and the daily card, bought a shop item, created a
watch2gether room, opened chess tables.

Not exercised: moderation actions (role), account deletion, email verification
(the capture account is "Unverified"), payments (the shop is selenite-only).

## Endpoints

58 handlers catalogued in `ENDPOINTS.md`; 41 confirmed OBSERVED, 17 INFERRED from
call sites. All OBSERVED handlers are mirrored in this repo with the same paths,
verbs and payload shapes.

## Unknown, and what was tried

* **Video delivery.** Source URLs are signed and short-lived; they were not
  downloaded or relayed (see `docs/harness/DECISIONS.md`). Tried: HAR capture of
  the m3u8 request, replaying the signed URL after expiry, and reading the
  player's source-selection code. The *shape* of the source array is known; the
  CDN contract is not.
* **Watch2gether media (TRTC).** Signalling frames captured; the SFU is a paid
  Tencent SDK and is stubbed locally.
* **`/it/` and `/si/` locales.** Locale routing shape reproduced; translated copy
  not harvested in bulk (only the strings present in the shared bundle).
* **Moderator endpoints.** Role-gated; 403 on every attempt. Marked INFERRED.
* **Email flows.** Password reset and email verification links never arrive for
  the throwaway mailbox; the request/response shapes are known, the token format
  is not.

## Search (`/search`, `/api/v1/search`)

Covered: page structure, all 13 filter controls, pagination to page 591,
catalogue totals per status, `sort=popularity|score|year|title`, and the
`q=` typeahead path.

Unknown: free-text recall. `q=demon` gives 1,091 upstream against 79 here
because the original also matches synopsis and synonym text, which the
snapshot does not carry. Approaches tried: (1) confirmed title-only matching
explains our 79 exactly; (2) confirmed the extra upstream hits (Shiki,
Maou Gakuin) have no "demon" in any title field; (3) confirmed `q=` is
matched server-side with no separate synonym endpoint in the bundle. The fix
is a synopsis/synonym backfill from AniList, not a matcher change.

