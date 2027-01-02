# Database traffic and the plan off Supabase

The Supabase org is over its plan quota. Measured 2027-01-02, the database was
still up and accepting writes; the restriction notice only bites later, but the
traffic behind it is real.

## What was actually consuming the quota

| Table | Full scans | What each scan moved |
|---|---|---|
| `reanime.state` | 272,385 | the whole document, 377 kB |
| `reanime.sessions` | 1,422,269 | a small table, but scanned far too often |

`272,385 x 377 kB` is roughly 100 GB of egress from the document alone. The
document is read and rewritten whole on every write, and the write rate was
driven by player heartbeats: a paused tab repeats the same position on a timer,
and each repeat wrote the entire document.

The document had also grown to 372 kB: 402 notifications (134 kB) and 284 XP
ledger rows (58 kB) against eleven accounts.

## What changed

1. Live document pruned: 402 -> 181 notifications, 284 -> 53 XP rows,
   372 kB -> 254 kB. 2,781 expired stream pins deleted.
2. Ceilings lowered in code: notifications 4000 -> 600, XP ledger 5000 -> 600,
   so the document cannot creep back to its old size.
3. An unverified heartbeat that does not move the position no longer writes at
   all. Verified beats still write, because they earn credit.

## Next, in order of payoff

1. **Progress out of the document.** Progress rows are the write driver. A
   `progress(user_id, anime_id, episode_id)` table with an upsert keeps
   heartbeats at one row instead of a 254 kB document. This is the single
   biggest remaining win and does not change any API shape.
2. **Sessions to Cloudflare KV.** Session reads are hot and writes are rare
   (one per login). KV is the right shape and takes 1.4M scans off Postgres.
3. **The document to D1 or KV.** The store is already one JSON document keyed
   by id, which maps cleanly onto D1 (`state(id, doc, version)`) or KV
   (`state:main`). Writes are the constraint: KV allows 1k/day, D1 allows 5M
   rows/day, so D1 is the target if the document stays the write unit.
4. **Stream pins to KV or D1.** They are a pure cache with a two-day TTL.

Until then the Worker already keeps a copy of the document in the colo cache
and shares a version probe, so a reader costs one small row, not 254 kB.
