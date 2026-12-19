#!/usr/bin/env bash
# Build the Worker, publish it, and move ch.4kun.top off the Vercel CNAME onto it.
#
# Needs one credential: CLOUDFLARE_API_TOKEN with
#   Account > Workers Scripts:Edit   (wrangler deploy, workers/domains attach)
#   Zone (4kun.top) > DNS:Edit       (replace the CNAME)
#   Account > Account Settings:Read  (wrangler reads /accounts)
# Usage: CLOUDFLARE_API_TOKEN=... ./scripts/cutover-worker.sh [--keep-records]
set -euo pipefail

ACCOUNT="${CLOUDFLARE_ACCOUNT_ID:-4ab0504b25174d8116bfb9d014b580d8}"
ZONE_NAME="${ZONE_NAME:-4kun.top}"
HOST="${HOST:-ch.4kun.top}"
SERVICE="${SERVICE:-cloudhubv2-app}"
WORKER_SUBDOMAIN="${WORKER_SUBDOMAIN:-cloudhubv2-app.itzjay4kyt.workers.dev}"
KEEP_RECORDS=0
[ "${1:-}" = "--keep-records" ] && KEEP_RECORDS=1

API=https://api.cloudflare.com/client/v4
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN (Workers Scripts:Edit + Zone DNS:Edit)}"
auth=(-H "Authorization: Bearer $CLOUDFLARE_API_TOKEN")

say() { printf '\n== %s\n' "$*"; }

say "1/6 token"
curl -sS "${auth[@]}" "$API/user/tokens/verify" | jq -c '{valid:.success, errors:.errors}'
curl -sS "${auth[@]}" "$API/accounts/$ACCOUNT" | jq -c '{account:.success, name:.result.name, errors:.errors}'

say "2/6 build (adapter-cloudflare)"
ADAPTER=cloudflare npm run build
test -f .svelte-kit/cloudflare/_worker.js

say "3/6 deploy $SERVICE"
npx wrangler deploy

say "4/6 worker preview before the cutover"
curl -sS "https://$WORKER_SUBDOMAIN/api/v1/watch/one-piece-xamk74?ep=1" \
	| jq -c '{dubbed:.anime.dubbed, subbed:.anime.subbed, flagged:([.episodes[] | select(.dub)] | length)}'

say "5/6 move $HOST onto the worker"
ZONE=$(curl -sS "${auth[@]}" "$API/zones?name=$ZONE_NAME" | jq -r '.result[0].id // empty')
[ -n "$ZONE" ] || { echo "zone $ZONE_NAME not visible to this token"; exit 1; }
echo "zone $ZONE"

if [ "$KEEP_RECORDS" -eq 0 ]; then
	# A Workers custom domain refuses to replace a record it does not manage, so the
	# Vercel CNAME has to go first.
	for id in $(curl -sS "${auth[@]}" "$API/zones/$ZONE/dns_records?name=$HOST" \
		| jq -r '.result[] | select(.type == "CNAME" or .type == "A" or .type == "AAAA") | .id'); do
		curl -sS "${auth[@]}" -X DELETE "$API/zones/$ZONE/dns_records/$id" | jq -c '{deleted:.success}'
	done
fi

curl -sS "${auth[@]}" -X POST "$API/accounts/$ACCOUNT/workers/domains" \
	-H 'Content-Type: application/json' \
	-d "{\"zone_id\":\"$ZONE\",\"hostname\":\"$HOST\",\"service\":\"$SERVICE\",\"environment\":\"production\"}" \
	| jq -c '{attached:.success, errors:.errors, domain:.result.hostname}'

say "6/6 verify $HOST"
curl -sSI "https://$HOST" | grep -iE '^(server|cf-ray|x-vercel|content-type)' || true
curl -sS "https://$HOST/api/v1/watch/one-piece-xamk74?ep=1" \
	| jq -c '{dubbed:.anime.dubbed, subbed:.anime.subbed, flagged:([.episodes[] | select(.dub)] | length)}'

cat <<'EOF'

Expect: server: cloudflare, no x-vercel-* headers, dubbed 1164, flagged 1164.
If the attach answers "record already exists", clear x-vercel-* by deleting the
remaining records and re-run, or use: npx wrangler deploy --domain ch.4kun.top
EOF
