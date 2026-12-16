"""Mirror the public search catalogue (21k titles) as compact JSON."""
import json
import os
import time
import urllib.request

OUT = 'data/search-catalog.json'
LIMIT = 100
BASE = 'https://reanime.cz/api/v1/search?limit={l}&offset={o}'

KEEP = (
    'anime_id', 'anilist_id', 'title', 'format', 'status', 'genres', 'season',
    'season_year', 'episodes', 'duration', 'subbed', 'dubbed', 'average_score',
    'popularity', 'rating', 'can_watch', 'can_request'
)


def fetch(offset):
    req = urllib.request.Request(
        BASE.format(l=LIMIT, o=offset),
        headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://reanime.cz/search'},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def compact(row):
    out = {k: row[k] for k in KEEP if k in row}
    cover = row.get('cover_image') or {}
    out['cover_image'] = {
        'large': cover.get('large') or cover.get('extra_large') or '',
        'color': cover.get('color') or '#1f2937',
    }
    return out


rows = []
offset = 0
total = None
while True:
    data = fetch(offset)
    total = data['total']
    batch = data['results']
    if not batch:
        break
    rows.extend(compact(r) for r in batch)
    offset += LIMIT
    if offset % 1000 == 0 or offset >= total:
        print(f'{offset}/{total}', flush=True)
    if offset >= total:
        break
    time.sleep(0.15)

json.dump({'total': total, 'anime': rows}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', len(rows), os.path.getsize(OUT) // 1024, 'KB')
