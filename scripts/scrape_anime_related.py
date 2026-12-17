"""Mirror the cast and recommendation endpoints of every anime detail page.

`GET /api/v1/anime/<id>/characters` and `.../recommendations` are fetched
lazily by the Cast and Recommendations tabs, so they are not part of the
`__data.json` node. This stores both verbatim in `data/anime-related.json.gz`.

Usage: python3 scripts/scrape_anime_related.py [--workers 5]
"""
import gzip
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://reanime.cz'
OUT = 'data/anime-related.json.gz'
HEADERS = {
    'accept': 'application/json',
    'accept-language': 'en-US,en;q=0.9',
    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}


def get(path, tries=3):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(BASE + path, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=45) as res:
                return json.loads(res.read())
        except Exception as exc:  # noqa: BLE001 - network retry
            if attempt == tries - 1:
                print(f'  ! {path}: {exc}', file=sys.stderr)
                return None
            time.sleep(1.2 * (attempt + 1))


def fetch(anime_id):
    return anime_id, {
        'characters': get(f'/api/v1/anime/{anime_id}/characters'),
        'recommendations': get(f'/api/v1/anime/{anime_id}/recommendations'),
    }


def main():
    workers = 5
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == '--workers':
            workers = int(args[i + 1])

    ids = [row['anime_id'] for row in json.load(open('data/catalog.json'))['anime']]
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
            if data['characters'] or data['recommendations']:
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
