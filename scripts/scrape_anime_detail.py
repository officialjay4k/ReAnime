"""Mirror the SvelteKit `__data.json` payload of every anime detail page.

Upstream renders `/anime/<id>` server-side from one data node holding
`{anime, resume, discussions, seo}`. This script fetches that node for every
catalog entry and writes it to `data/anime-detail.json.gz`, so the clone can
serve the same shapes without inventing fields.

Usage: python3 scripts/scrape_anime_detail.py [--limit N] [--workers 6]
"""
import gzip
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://reanime.cz'
OUT = 'data/anime-detail.json.gz'


def decode(payload):
    nodes = payload['nodes']
    pool = nodes[2]['data']
    root = pool[0]

    def walk(value, depth=0):
        if depth > 40:
            return None
        if isinstance(value, int) and not isinstance(value, bool):
            if value <= 0 or value >= len(pool):
                return None
            got = pool[value]
            if isinstance(got, (dict, list)):
                return walk(got, depth + 1)
            return got
        if isinstance(value, dict):
            return {k: walk(v, depth + 1) for k, v in value.items()}
        if isinstance(value, list):
            return [walk(v, depth + 1) for v in value]
        return value

    return {
        'anime': walk(root.get('anime')),
        'resume': walk(root.get('resume')),
        'discussions': walk(root.get('discussions')),
        'seo': walk(root.get('seo')),
    }


def fetch(anime_id, tries=3):
    url = f'{BASE}/anime/{anime_id}/__data.json'
    for attempt in range(tries):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    'accept': 'application/json',
                    'accept-language': 'en-US,en;q=0.9',
                    'referer': f'{BASE}/anime/{anime_id}',
                    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
                    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                },
            )
            with urllib.request.urlopen(req, timeout=45) as res:
                return anime_id, decode(json.loads(res.read()))
        except Exception as exc:  # noqa: BLE001 - network retry
            if attempt == tries - 1:
                print(f'  ! {anime_id}: {exc}', file=sys.stderr)
                return anime_id, None
            time.sleep(1.5 * (attempt + 1))


def main():
    limit = None
    workers = 6
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == '--limit':
            limit = int(args[i + 1])
        if arg == '--workers':
            workers = int(args[i + 1])

    catalog = json.load(open('data/catalog.json'))['anime']
    ids = [row['anime_id'] for row in catalog]
    if limit:
        ids = ids[:limit]

    store = {}
    try:
        with gzip.open(OUT, 'rt') as fh:
            store = json.load(fh)
    except FileNotFoundError:
        pass

    todo = [i for i in ids if i not in store]
    print(f'{len(ids)} anime, {len(todo)} to fetch')
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for n, (anime_id, data) in enumerate(pool.map(fetch, todo), 1):
            if data:
                store[anime_id] = data
            if n % 25 == 0:
                print(f'  {n}/{len(todo)}')
                with gzip.open(OUT, 'wt') as fh:
                    json.dump(store, fh, ensure_ascii=False)

    with gzip.open(OUT, 'wt') as fh:
        json.dump(store, fh, ensure_ascii=False)
    print(f'wrote {len(store)} entries to {OUT}')


if __name__ == '__main__':
    main()
