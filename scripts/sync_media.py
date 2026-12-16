import json
import subprocess


def get(url):
    out = subprocess.run(['curl', '-s', '--max-time', '60', '-H', 'user-agent: Mozilla/5.0', url],
                         capture_output=True, text=True).stdout
    try:
        return json.loads(out)
    except Exception:
        return {}


catalog = json.load(open('data/catalog.json'))
alias = json.load(open('data/slug-aliases.json'))
by_id = {a['anime_id']: a for a in catalog['anime']}
reverse = {v: k for k, v in alias.items()}

items = {}
for path in ('home/latest-aired', 'home/new-on-site', 'home/upcoming'):
    for a in get('https://reanime.cz/api/v1/' + path + '?limit=24')['data']:
        items[a['anime_id']] = a
for period in ('day', 'week', 'month'):
    for a in get('https://reanime.cz/api/v1/top/anime?period=' + period + '&limit=20')['data']:
        items[a['anime_id']] = a

inserted = 0
patched = 0
for aid, item in items.items():
    local = aid if aid in by_id else alias.get(aid)
    rec = by_id.get(local)
    if not rec:
        title = item.get('title') or {}
        rec = {
            'anime_id': aid,
            'anilist_id': 0,
            'mal_id': 0,
            'title': title,
            'cover_image': item.get('cover_image') or {},
            'banner_image': item.get('banner_image'),
            'clearart': item.get('clearart'),
            'description': '',
            'genres': item.get('genres') or [],
            'format': item.get('format') or 'TV',
            'status': item.get('status') or '',
            'raw_status': item.get('status') or '',
            'episodes': item.get('episodes') or 0,
            'duration': item.get('duration') or '',
            'subbed': item.get('subbed') or 0,
            'dubbed': item.get('dubbed') or 0,
            'average_score': item.get('average_score') or 0,
            'mal_score': item.get('mal_score') or 0,
            'popularity': item.get('popularity') or 0,
            'rating': item.get('rating') or '',
            'season': item.get('season') or '',
            'season_year': item.get('season_year') or 0,
            'can_watch': bool(item.get('can_watch')),
            'can_request': bool(item.get('can_request')),
            'studios': [],
            'next_airing': None
        }
        catalog['anime'].append(rec)
        by_id[aid] = rec
        inserted += 1
    if item.get('banner_image'):
        rec['banner_image'] = item['banner_image']
    if item.get('cover_image'):
        rec['cover_image'] = item['cover_image']
    if item.get('clearart'):
        rec['clearart'] = item['clearart']
    patched += 1

json.dump(catalog, open('data/catalog.json', 'w'), indent=1)
print('patched', patched, 'inserted', inserted)

order = {}
for period in ('day', 'week', 'month'):
    ids = []
    for a in get('https://reanime.cz/api/v1/top/anime?period=' + period + '&limit=10')['data']:
        local = a['anime_id'] if a['anime_id'] in by_id else alias.get(a['anime_id'])
        if local and local in by_id and local not in ids:
            ids.append(local)
    order[period] = ids
    print(period, len(ids))
json.dump(order, open('data/trending-order.json', 'w'), indent=1)
