# The database, measured

`node scripts/db.mjs "<sql>"` runs SQL against production with the same SSL setup
the app uses (the URL comes from `DATABASE_URL` and is never printed).

## Shape

Postgres on Supabase, reached through a Cloudflare Hyperdrive binding
(`reanime-supabase`), schema `reanime`. Two tables:

| table | rows | what |
|---|---|---|
| `state` | 1 | the whole application document: `id`, `doc jsonb`, `version bigint`, `updated_at` |
| `state_backup_cleanup` | 1 | bookkeeping for the backup sweep |

Measured 2026-12-20: the live document is **25 kB** across **30 top-level keys**,
the largest being `news_cache` 31 kB of `pg_column_size` on the row copy, `shop`
11 kB, `progress` 6.8 kB, `users` 6.0 kB. `n_tup_upd` is 9,086 on that one row,
`n_dead_tup` 19, autovacuum has run 61 times with the last at 17:23 the same day.

## Why there are no indexes to add

A single-row table is read by sequential scan because that is the cheapest plan
available; the 31k `seq_scan` count on `state` is the version probe doing its job,
not a missing index. `pg_total_relation_size('reanime.state')` is 736 kB against a
25 kB document: that is retained TOAST from nine thousand full-document rewrites,
reclaimable only by `VACUUM FULL`, which takes an exclusive lock for a few
hundred kB of storage. Not worth it, and not run.

## What actually keeps it fast

- `refreshStore` probes `version` (one small row) and reads the document only when
  the version moved, with a 2 s floor between probes and a 1 s skip after init.
- `initStore` hydrates once per process; a cold isolate may recover from the edge
  copy instead of waiting for the pooler handshake.
- The document is small because it holds state, not the catalogue: anime, episodes
  and images are fetched from their own sources.

The database is therefore already at the shape its architecture allows. The
remaining lever would be normalising `doc` into tables, which is a schema
migration across every lane that reads it — not a performance pass.
