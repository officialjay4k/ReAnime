"""Strip third-party social payloads and branded SEO out of the detail snapshot.

The snapshot holds AniList/TMDB metadata plus two fields that belong to the site
it was captured from: `discussions` (their community threads, with their users'
handles) and `seo` (their branded titles, keywords and canonical URLs). Both are
rebuilt here from the title's own metadata so the page keeps its SEO shape
without carrying anyone else's content.
"""
import gzip
import json
import base64
from pathlib import Path

SRC = Path('data/anime-detail.json.gz')
rows = json.loads(gzip.decompress(SRC.read_bytes()))


def clean_title(anime: dict) -> str:
    t = anime.get('title') or {}
    return t.get('english') or t.get('romaji') or t.get('native') or anime.get('anime_id', '')


def clean_seo(anime: dict) -> dict:
    title = clean_title(anime)
    year = anime.get('season_year')
    genres = [g for g in (anime.get('genres') or []) if isinstance(g, str)]
    eps = anime.get('episodes_total')
    synopsis = ' '.join(str(anime.get('description') or '').replace('<br>', ' ').split())[:180]
    cover = (anime.get('cover_image') or {}).get('extra_large') or (anime.get('cover_image') or {}).get('large')
    return {
        'title': f'{title}{f" ({year})" if year else ""}',
        'description': synopsis,
        'keywords': ', '.join([title, *genres]),
        'canonical': f'/anime/{anime.get("anime_id", "")}',
        'image': cover or '',
        'robots': 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    }


dropped_discussions = 0
rewritten_seo = 0
for key, detail in rows.items():
    if detail.get('discussions'):
        dropped_discussions += 1
    detail['discussions'] = {'posts': [], 'total': 0}
    anime = detail.get('anime') or {}
    detail['seo'] = clean_seo(anime)
    rewritten_seo += 1

raw = json.dumps(rows, separators=(',', ':')).encode()
SRC.write_bytes(gzip.compress(raw, 9))
Path('data/anime-detail.json.gz.b64').write_text(base64.b64encode(gzip.compress(raw, 9)).decode())
print(f'rows={len(rows)} discussions_cleared={dropped_discussions} seo_rebuilt={rewritten_seo}')
print(f'size={SRC.stat().st_size}')
