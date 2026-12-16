import json
import subprocess

UA = {'user-agent': 'Mozilla/5.0'}


def get(url):
    out = subprocess.run(['curl', '-s', '--max-time', '60', '-H', 'user-agent: Mozilla/5.0', url],
                         capture_output=True, text=True).stdout
    try:
        return json.loads(out)
    except Exception:
        return {}


catalog = json.load(open('data/catalog.json'))
alias = json.load(open('data/slug-aliases.json'))
episodes = json.load(open('data/episodes.json'))
order = json.load(open('data/home-order.json'))

known = {a['anime_id'] for a in catalog['anime']}
wanted = []
for row in ('latest', 'new', 'upcoming'):
    for aid in [a['anime_id'] for a in get('https://reanime.cz/api/v1/home/' + {
            'latest': 'latest-aired', 'new': 'new-on-site', 'upcoming': 'upcoming'}[row] + '?limit=24')['data']]:
        if aid not in known and aid not in wanted:
            wanted.append(aid)

print('to ingest', len(wanted))

for aid in wanted:
    d = get('https://reanime.cz/api/v1/anime/' + aid)
    if not d.get('anime_id'):
        print('skip', aid)
        continue
    rec = {
        'anime_id': d['anime_id'],
        'anilist_id': d.get('anilist_id') or 0,
        'mal_id': d.get('mal_id') or 0,
        'title': d.get('title') or {},
        'cover_image': d.get('cover_image') or {},
        'banner_image': d.get('banner_image') or '',
        'clearart': '',
        'description': d.get('description') or '',
        'format': d.get('format') or 'TV',
        'status': d.get('status') or 'Finished',
        'raw_status': (d.get('status') or 'FINISHED').upper().replace(' ', '_'),
        'season': d.get('season') or 'WINTER',
        'season_year': d.get('season_year') or 0,
        'episodes': d.get('episodes_total') or 0,
        'duration': str(d.get('duration') or 24) + 'm',
        'subbed': d.get('subbed') or 0,
        'dubbed': d.get('dubbed') or 0,
        'average_score': d.get('average_score') or 0,
        'mal_score': d.get('mal_score') or 0,
        'popularity': d.get('popularity') or 0,
        'rating': d.get('rating') or 'PG-13 - Teens 13 or older',
        'can_watch': bool(d.get('can_watch')),
        'can_request': bool(d.get('can_request')),
        'next_airing': d.get('next_airing_episode'),
        'studios': d.get('studios') or []
    }
    catalog['anime'].append(rec)
    known.add(aid)
    alias[aid] = aid
    eps = get('https://reanime.cz/api/v1/anime/' + aid + '/episodes?limit=100&offset=0').get('data') or []
    keys = ['episode_number', 'episodeId', 'title', 'thumbnail', 'aired', 'playable', 'dubbed', 'subbed',
            'duration', 'description', 'is_filler', 'is_recap', 'site', 'url']
    episodes[aid] = [{k: e.get(k) for k in keys} for e in eps]
    print('added', aid, rec['title'].get('romaji', '')[:40], len(eps))

json.dump(catalog, open('data/catalog.json', 'w'), indent=1)
json.dump(alias, open('data/slug-aliases.json', 'w'), indent=1, sort_keys=True)
json.dump(episodes, open('data/episodes.json', 'w'))
print('catalog now', len(catalog['anime']))
