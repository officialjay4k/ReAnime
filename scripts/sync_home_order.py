import json
import subprocess


def get(url):
    out = subprocess.run(['curl', '-s', '--max-time', '60', '-H', 'user-agent: Mozilla/5.0', url],
                         capture_output=True, text=True).stdout
    try:
        return json.loads(out)
    except Exception:
        return {}


catalog = json.load(open('data/catalog.json'))['anime']
alias = json.load(open('data/slug-aliases.json'))
known = {a['anime_id'] for a in catalog}

order = {}
for row, path in (('latest', 'latest-aired'), ('new', 'new-on-site'), ('upcoming', 'upcoming')):
    ids = []
    for a in get('https://reanime.cz/api/v1/home/' + path + '?limit=24')['data']:
        local = a['anime_id'] if a['anime_id'] in known else alias.get(a['anime_id'])
        if local and local in known and local not in ids:
            ids.append(local)
        elif a['anime_id'] in known and a['anime_id'] not in ids:
            ids.append(a['anime_id'])
    order[row] = ids
    print(row, len(ids))

json.dump(order, open('data/home-order.json', 'w'), indent=1)
