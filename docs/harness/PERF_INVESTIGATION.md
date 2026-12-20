# Page switches: where the seconds went

Reported symptom: switching pages took up to 54 seconds. Warm production
measurements while writing this were already 0.1–0.8 s, so the number was the
tail of a stall, not the steady state. This file records what produced that
tail and what now bounds it.

## What a page switch used to do

A client-side navigation asks for one `__data.json`. The loader then asked for
**eight** `/api/v1/...` endpoints. Each of those went through `dispatch`, which
re-parsed cookies, resolved the viewer, took a write mark and logged. None of
that is expensive on its own; the cost was the *store* work behind it:

| Step | Old behaviour | Cost when the pooler stalls |
| --- | --- | --- |
| `initStore()` on a cold isolate | awaited, up to 3 s, before the edge copy was even tried | 3 s |
| `recoverFromEdge()` | only after `initStore` gave up | 0.8 s |
| `refreshStore()` | version probe per request, no single-flight, 200 ms window | 1 probe × N |
| `query()` retry | 4 s deadline × 3 retries, each on a fresh pool | **16 s per statement** |
| Home fan-out | 8 endpoints, 8 chances to wait | up to 8 × 16 s |

The retry ladder is the 54 s: a stalled pooler is not a dead socket, but every
attempt waited out the full 4 s deadline before trying again.

## What changed

1. **`query()` has a budget.** `PG_QUERY_BUDGET` (6 s) caps the whole call,
   retries included. A *stalled* pooler (`timeout exceeded`, `deadline
   exceeded`) is not retried at all — the next attempt queues behind the same
   backlog — the pool is dropped for the following request and the caller fails
   fast into its fallback. Only a socket that died is retried, at most twice.
2. **Cold isolates read the colo copy first.** `recoverFromEdge()` runs before
   `initStore()`; a hit paints immediately and `initStore` finishes behind the
   request. Postgres is only awaited when no copy exists anywhere.
3. **One probe per isolate at a time, shared through the edge.** The version
   answer is cached at `/__store-cache/version` with `max-age=5`, so most
   requests never touch Postgres at all. `refreshStore({ force: true })` skips
   both the window and the cache when certainty is needed (auth).
4. **The front page is one call.** `GET /api/v1/home` builds every rail from the
   document the request already holds. The individual endpoints stay for rails
   that paginate.
5. **A session is never lost across isolates.** `mergeDocs` now matches rows by
   the same identity the delta writer uses, so a sign-in committed on one
   isolate is not dropped by a merge on another. If a request carries a session
   cookie this isolate does not know, `hooks.server.ts` forces one read before
   rendering, which is what made a comment POST answer 401 while the page still
   showed the user signed in.

## Measurements (node adapter, this machine, real Postgres)

| Route | Warm | Queries per request |
| --- | --- | --- |
| `/home` | 26 ms | 1 `select version` (no document read) |
| `/leaderboard` | 45 ms | 1 `select version` |
| `/settings` | 4 ms | 1 `select version` |
| `/search` | 222 ms cold, then < 30 ms | 1 `select version` |
| `/api/v1/home` | 3 ms | — |

`PG_TRACE=1` prints every statement, which is how the query counts above were
taken.

## Reproducing the check

```bash
ADAPTER=node npm run build          # `node server.js` serves `build/`
PORT=12003 PG_TRACE=1 node server.js
curl -s -o /dev/null -w '%{time_total}\n' http://127.0.0.1:12003/home
```

`npm run build` with no `ADAPTER` writes the Vercel output; the local server
reads `build/`, so a node build is required before timing anything locally.

## Still open

- The Cloudflare zone's Browser Cache TTL and the Worker's own limits are
  outside this repository; the cache-header side is covered in `CACHING.md`.
- A cold *colo* with an empty edge cache still pays one document read. That is
  bounded by the 3 s first-byte budget, not eliminated.
