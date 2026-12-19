#!/usr/bin/env bash
# Dump the live database, park the dump in R2, restore it into a throwaway
# cluster and print the row counts. Proves the backup is restorable before a
# launch, without writing anything back to the source.
#
#   DATABASE_URL=postgresql://... scripts/backup-restore-drill.sh
#
# Set SKIP_UPLOAD=1 to leave the dump on disk only.
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL to the v2 connection string}"
if [[ "$DATABASE_URL" == *xddljjtxbssmyyzvhxcm* ]]; then
	echo "refusing to run: that connection string points at the v1 project" >&2
	exit 2
fi

BUCKET="${BUCKET:-cloudhub-backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP="/tmp/cloudhub-v2-$STAMP.dump"
PORT="${PORT:-55432}"
PGDATA="$(mktemp -d /tmp/cloudhub-restore-XXXXXX)"

echo "1/5 dump"
# vault belongs to Supabase itself, not to the app.
pg_dump --no-owner --no-privileges --exclude-schema=vault --format=custom --file="$DUMP" "$DATABASE_URL"
echo "    $(du -h "$DUMP" | cut -f1) $DUMP"

if [[ "${SKIP_UPLOAD:-0}" != "1" ]]; then
	echo "2/5 upload to r2://$BUCKET"
	if [[ -n "${CLOUDFLARE_API_TOKEN:-${Cloudflare_API_Token:-}}" ]]; then
		CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-$Cloudflare_API_Token}" \
			npx wrangler r2 object put "$BUCKET/dumps/$(basename "$DUMP")" --file "$DUMP" --remote
	elif command -v aws >/dev/null; then
		AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
			aws s3 cp "$DUMP" "s3://$BUCKET/dumps/$(basename "$DUMP")" \
			--endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"
	elif python3 -c 'import boto3' 2>/dev/null; then
		python3 scripts/r2-upload.py "$BUCKET" "dumps/$(basename "$DUMP")" "$DUMP"
	else
		echo "    no S3 client: pip install boto3, then rerun" >&2
		exit 3
	fi
else
	echo "2/5 upload skipped"
fi

echo "3/5 start a throwaway cluster on $PORT"
initdb -D "$PGDATA" -U postgres --auth=trust >/dev/null
pg_ctl -D "$PGDATA" -o "-p $PORT -k /tmp" -l /tmp/cloudhub-restore.log start >/dev/null
trap 'pg_ctl -D "$PGDATA" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$PGDATA"' EXIT
createdb -h /tmp -p "$PORT" -U postgres cloudhub_restore

echo "4/5 restore"
pg_restore --no-owner --no-privileges -h /tmp -p "$PORT" -U postgres -d cloudhub_restore "$DUMP" \
	|| echo "    restore reported warnings (Supabase-managed extensions are not in a plain cluster)"

echo "5/5 counts"
SCHEMA="$(psql -h /tmp -p "$PORT" -U postgres -d cloudhub_restore -tAc \
	"select table_schema from information_schema.tables where table_name = 'state' order by (table_schema = 'cloudhub') desc limit 1")"
if [[ -z "$SCHEMA" ]]; then
	echo "FAIL no state table in the restored database" >&2
	exit 1
fi
psql -h /tmp -p "$PORT" -U postgres -d cloudhub_restore -tAc \
	"select doc from $SCHEMA.state where id = 'main'" | python3 -c '
import json, sys
doc = json.load(sys.stdin)
def n(key):
    value = doc.get(key)
    return len(value) if isinstance(value, list) else 0
users = doc.get("users") or []
ledger = sum(int(u.get("selenite") or 0) for u in users)
earned = sum(int(u.get("seleniteEarned") or 0) for u in users)
spent = sum(int(u.get("seleniteSpent") or 0) for u in users)
print(json.dumps({
    "users": n("users"),
    "profiles_with_bio": sum(1 for u in users if u.get("bio")),
    "watchlist": n("watchlist"),
    "comments": n("comments"),
    "wallet_balance_total": ledger,
    "selenite_earned_total": earned,
    "selenite_spent_total": spent,
    "wallets_nonzero": sum(1 for u in users if int(u.get("selenite") or 0) != 0),
    "shop_claims": n("shop_claims"),
    "level_events": n("level_events"),
}, indent=1))
'
echo "OK restored $SCHEMA.state from $(basename "$DUMP")"
