"""Resolve stale catalog slugs against upstream's live search index.

`data/catalog.json` was mirrored earlier and some `anime_id` slugs no longer
exist upstream (they return the "Anime not found" data node). This script asks
`/api/v1/search` for each title and matches on `anilist_id`, then rewrites the
catalog ids and records the old slug in `data/slug-aliases.json` so old links
still resolve.

Usage: python3 scripts/resolve_anime_slugs.py [--limit N]
"""
import json
import subprocess
import sys
import time
import urllib.parse

BASE = 'https://reanime.cz'
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'


def search(query):
    url = f'{BASE}/api/v1/search?q={urllib.parse.quote(query)}&limit=10'
    out = subprocess.run(['curl', '-s', '-A', UA, url], capture_output=True, text=True).stdout
    try:
        return json.loads(out).get('results', [])
    except json.JSONDecodeError:
        return []


def main():
    limit = None
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == '--limit':
            limit = int(args[i + 1])

    catalog = json.load(open('data/catalog.json'))
    rows = catalog['anime'][:limit] if limit else catalog['anime']
    aliases = json.load(open('data/slug-aliases.json'))

    unresolved = []
    for n, row in enumerate(rows, 1):
        old = row['anime_id']
        title = row['title']
        for query in (title.get('user_preferred'), title.get('romaji'), title.get('english')):
            if not query:
                continue
            results = search(query)
            hit = next((r for r in results if r.get('anilist_id') == row.get('anilist_id')), None)
            if hit is None:
                hit = next(
                    (r for r in results if r['title'].get('romaji') == title.get('romaji')),
                    None,
                )
            if hit:
                if hit['anime_id'] != old:
                    aliases[old] = hit['anime_id']
                    row['anime_id'] = hit['anime_id']
                break
            time.sleep(0.15)
        else:
            unresolved.append(old)
        if n % 40 == 0:
            print(f'  {n}/{len(rows)}')

    json.dump(catalog, open('data/catalog.json', 'w'), ensure_ascii=False)
    json.dump(aliases, open('data/slug-aliases.json', 'w'), ensure_ascii=False, indent=1)
    print(f'done: {len(aliases)} aliases, {len(unresolved)} unresolved')
    if unresolved:
        print('unresolved:', unresolved[:20])


if __name__ == '__main__':
    main()
