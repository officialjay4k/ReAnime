# Database traffic: what leaves the box and what it costs

The store is one `jsonb` document in one row (`<schema>.state`). Every write
sends the whole document, so the only lever that matters is _how often_ and
_how much_ gets read and written.

## Read path

| Situation                     | Before                         | Now                                                                    |
| ----------------------------- | ------------------------------ | ---------------------------------------------------------------------- |
| Any request on a warm isolate | `select version` (uncoalesced) | `select version`, single-flight, shared through the colo cache for 5 s |
| Version unchanged             | —                              | nothing else                                                           |
| Version moved                 | full document (31 kB)          | full document (20 kB after pruning)                                    |
| Cold isolate                  | `initStore` first (up to 3 s)  | colo copy first; Postgres only if no copy exists                       |

`/api/v1/health` reports the counters, so the hit rate is measured rather than
assumed:

```json
{
	"store": { "probes": 120, "probeHits": 118, "docReads": 2, "writes": 5 },
	"edge": { "hits": 96, "misses": 24, "sets": 24, "errors": 0 }
}
```

## Write path

A write used to read the document first, apply its delta, and write the result:
62 kB of traffic for one like. It now writes optimistically against the version
this isolate already holds and only reads when that version moved underneath it:

```
update <schema>.state set doc = $1::jsonb, version = version + 1
 where id = 'main' and version = $2 returning version
```

A conflict (0 rows) falls back to read-merge-replay, which is the old path. The
delta is still what the handler produced, so two isolates writing different rows
both land.

## Document size

The document only grows, and it is copied on every read. Three collections were
being kept forever and are now trimmed when the document is hydrated or written
(`pruneDoc`):

| Collection                 | Rule                                              | Why                                                              |
| -------------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| `sessions`                 | newest 8 per account, nothing older than 120 days | a session row is 60 bytes of dead weight once the cookie is gone |
| `xp_awards`, `aura_awards` | newest 200 per account                            | an audit log, not state                                          |
| `level_events`             | newest 40 per account                             | same                                                             |

User content — posts, comments, lists, messages, watchlist, progress — is never
pruned. Measured effect on the live document: 31,413 bytes and 162 sessions →
20,784 bytes and 30 sessions.

## Lists

Every list endpoint clamps its page size: `/leaderboard` 25, `/admin/users` 100
(default 50, now paginated), search 48, comments 20 per page, watchlist and
notifications paginated. No endpoint returns a whole collection.

## Client bundle

`node scripts/audit-secrets.mjs` scans the built client for connection strings,
service keys and server-only variable names and fails the run on a hit. It
passes on the current build (379 files). The app has no Supabase client at all —
the database is reached only from the server through `pg`.

## What is not done

- The document is still the unit of write. Splitting hot collections (comments,
  progress) into their own rows would cut a write to a few hundred bytes, and is
  the next real step if traffic grows.
- Reading a delta instead of the document on a version bump needs a change log
  table; it is worth doing only when the document stops fitting in one read.

## One collection at a time

The document is a single `jsonb` row, so any write used to send all of it: a like
inside `votes` cost the same as a settings change. `writeCollection()` uses
`jsonb_set` on the one key when the delta touches exactly one collection and no
top-level value, which is the shape of chat, votes, progress, sessions,
notifications and watch sessions:

```sql
update <schema>.state
   set doc = jsonb_set(doc, '{chat}', $1::jsonb, true), version = version + 1, updated_at = now()
 where id = 'main' and version = $2
returning version
```

`canWritePartial()` decides, and refuses anything else: two collections moved, a
top-level value moved, or a collection whose traffic does not justify the extra
path (`users`, `anime` and the rest keep the full-document write).

`/api/v1/health` reports the split so the saving is measured rather than
assumed:

```json
{ "store": { "writes": 3, "partialWrites": 2, "partialSavedBytes": 142212 } }
```

Measured on the audit server with three chat messages: two writes took the
partial path and skipped 142 kB of document upload. The third was a full write
because it also touched a top-level value.

## The probe says which document it is serving

`/api/v1/health` used to answer `UP` for an isolate that was reading the wrong
schema, and that is exactly what happened: production serves `reanime`, the deploy
config named `cloudhub`, and a probe of the frozen copy looked healthy. The answer
now carries `schema` and `store.version` and `store.bytes` beside the counters, so
one request says which document, which revision and how large. `tests/health.test.ts`
pins it.

`total` on `/api/v1/admin/users` was the size of the page after slicing, not the
size of the table: a pager reading it would show "50 of 50" on a table of 60.
`tests/admin-users.test.ts` calls the route through `dispatch` with a session for a
fixture admin and checks both the clamp and the count.
