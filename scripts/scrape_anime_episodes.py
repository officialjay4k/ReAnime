"""Mirror the episode list of every watchable anime.

`/watch/<slug>/__data.json` carries the full episode list (1180 entries for
ONE PIECE) with filler/recap flags and per-episode sub/dub availability. Only
the fields the UI reads are kept, which keeps the mirror small.

Usage: python3 scripts/scrape_anime_episodes.py [--workers 4]
"""
import gzip
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://reanime.cz'
OUT = 'data/episodes-full.json.gz'
HEADERS = {
    'accept': 'application/json',
    'accept-language': 'en-US,en;q=0.9',
    'referer': BASE + '/',
    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}
KEEP = (
    'number',
    'episode_number',
    'episodeId',
    'title',
    'aired',
    'filler',
    'recap',
    'playable',
    'subbed',
    'dubbed',
)


def walk(pool, value, depth=0):
    if depth > 32:
        return None
    if isinstance(value, int) and not isinstance(value, bool):
        if value <= 0 or value >= len(pool):
            return None
        got = pool[value]
        if isinstance(got, (dict, list)):
            return walk(pool, got, depth + 1)
        return got
    if isinstance(value, dict):
        return {k: walk(pool, v, depth + 1) for k, v in value.items()}
    if isinstance(value, list):
        return [walk(pool, v, depth + 1) for v in value]
    return value


def fetch(slug, tries=3):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(f'{BASE}/watch/{slug}/__data.json', headers=HEADERS)
            with urllib.request.urlopen(req, timeout=90) as res:
                payload = json.loads(res.read())
            page_node = next(
                node
                for node in reversed(payload['nodes'])
                if node and node.get('type') == 'data'
            )
            pool = page_node['data']
            root = walk(pool, pool[0])
            episodes = root.get('episodes') if isinstance(root, dict) else None
            if not episodes:
                return slug, None
            return slug, [{k: ep.get(k) for k in KEEP if k in ep} for ep in episodes]
        except Exception as exc:  # noqa: BLE001 - network retry
            if attempt == tries - 1:
                print(f'  ! {slug}: {exc}', file=sys.stderr)
                return slug, None
            time.sleep(1.5 * (attempt + 1))


def main():
    workers = 4
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == '--workers':
            workers = int(args[i + 1])

    catalog = json.load(open('data/catalog.json'))['anime']
    ids = [row['anime_id'] for row in catalog if row.get('episodes')]
    store = {}
    try:
        with gzip.open(OUT, 'rt') as fh:
            store = json.load(fh)
    except FileNotFoundError:
        pass

    todo = [i for i in ids if i not in store]
    print(f'{len(ids)} anime with episodes, {len(todo)} to fetch')
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for n, (slug, episodes) in enumerate(pool.map(fetch, todo), 1):
            if episodes:
                store[slug] = episodes
            if n % 20 == 0:
                print(f'  {n}/{len(todo)}')
                with gzip.open(OUT, 'wt') as fh:
                    json.dump(store, fh, ensure_ascii=False)

    with gzip.open(OUT, 'wt') as fh:
        json.dump(store, fh, ensure_ascii=False)
    total = sum(len(v) for v in store.values())
    print(f'wrote {len(store)} anime / {total} episodes to {OUT}')


if __name__ == '__main__':
    main()
