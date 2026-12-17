#!/usr/bin/env bash
# Snapshot the JSON store. Safe to run while the server is up: it is a single file copy.
set -eu
DIR="${REANIME_DATA_DIR:-$(cd "$(dirname "$0")/.." && pwd)/data/runtime}"
OUT="${1:-$(cd "$(dirname "$0")/.." && pwd)/backups}"
mkdir -p "$OUT"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
cp "$DIR/db.json" "$OUT/db-$STAMP.json"
echo "wrote $OUT/db-$STAMP.json"
# keep the last 30
ls -1t "$OUT"/db-*.json 2>/dev/null | tail -n +31 | xargs -r rm --
