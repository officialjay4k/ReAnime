# Backup and restore drill (v2 database)

Run before a launch so we know the database can be brought back, not just copied.

```
CLOUDFLARE_API_TOKEN=... DATABASE_URL=postgresql://... scripts/backup-restore-drill.sh
```

The script refuses to run if the connection string names the v1 project
(`xddljjtxbssmyyzvhxcm`). Nothing is written to the source database: it is read
only, and the restore goes into a throwaway cluster under `/tmp`.

## What it does

1. `pg_dump --format=custom --no-owner --no-privileges --exclude-schema=vault`.
   `vault` belongs to Supabase itself, not to the app, and cannot be created on a
   plain cluster.
2. Uploads the dump to the R2 bucket `cloudhub-backups` under `dumps/`
   (wrangler first, then `aws s3 cp`, then `scripts/r2-upload.py` over the S3 API).
3. `initdb` a scratch cluster on port 55432 and `pg_restore` into it.
4. Prints the counts the launch cares about and exits non-zero if the `state`
   table is missing.

`SKIP_UPLOAD=1` keeps the dump on local disk only.

## Run of 2026-12-19

Source: v2, `aws-1-us-east-2.pooler.supabase.com` — verified not to be v1 before
running. Dump 316 KB, restored into PostgreSQL 17 locally.

| Check | Count |
| --- | --- |
| users (profiles) | 2 |
| watchlist rows | 4 |
| comments | 1 |
| wallet balance (sum of `selenite`) | 615 |
| wallets with a non-zero balance | 2 |
| selenite spent (sum) | 75 |
| shop claims | 1 |
| level-up events | 9 |

Restore reported two warnings, both for the Supabase-managed `supabase_vault`
extension that a plain cluster does not ship; every app table and row restored.

Round trip: the object downloaded back from R2 has the same SHA-256 as the local
dump (`336f8f8c…07d3319`).

## Notes

- The app keeps its whole document in one row, `cloudhub.state(id = 'main', doc jsonb)`.
  The schema above is what the app's own queries use, so a dump of that schema plus
  that row is the whole application state.
- R2 upload needs a token with R2 write on `cloudhub-backups`. The S3 keys that
  came with the account were rejected (`Unauthorized`), so wrangler with the API
  token is the working path.
- A dump taken while the app is writing is transactionally consistent
  (`pg_dump` snapshots), but the row is updated by every request, so a dump from a
  quiet minute is preferred.
