"""Mirror upstream community top posts (and their authors) into the local db."""
import json
import subprocess
import time
import random
import string

API = 'https://reanime.cz/api/v1'
DB = 'data/runtime/db.json'


def get(path):
    out = subprocess.run(['curl', '-s', '--max-time', '60', '-H', 'user-agent: Mozilla/5.0', API + path],
                         capture_output=True, text=True).stdout
    return json.loads(out)


def rid(n=20):
    return ''.join(random.choice(string.hexdigits.lower()[:16]) for _ in range(n))


def main():
    db = json.load(open(DB))
    users = {u['id']: u for u in db['users']}
    posts = {p['id']: p for p in db['posts']}
    payload = get('/community/top-posts?limit=50')
    added = 0
    for order, p in enumerate(payload.get('posts', [])):
        uid = p.get('author_id') or p.get('author')
        user = users.get(uid)
        if not user:
            user = {
                'id': uid,
                'username': p.get('author') or 'user',
                'displayName': p.get('author_display_name') or p.get('author') or 'user',
                'email': f'{uid}@reanime.local',
                'password': '',
                'pfp': p.get('author_avatar') or '',
                'avatarFrame': p.get('author_frame') or '',
                'nameplate': p.get('author_plate') or '',
                'level': int(p.get('author_level') or 1),
                'xp': 0,
                'selenite': 0,
                'role': p.get('author_role') or 'User',
                'createdAt': p.get('created_at') or time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                'banner': '',
                'bio': '',
                'aura': p.get('author_aura') or 0
            }
            users[uid] = user
            db['users'].append(user)
        else:
            user['displayName'] = p.get('author_display_name') or user.get('displayName')
            user['pfp'] = p.get('author_avatar') or user.get('pfp')
            user['avatarFrame'] = p.get('author_frame') or user.get('avatarFrame')
            user['nameplate'] = p.get('author_plate') or user.get('nameplate')
            user['level'] = int(p.get('author_level') or user.get('level') or 1)
            user['role'] = p.get('author_role') or user.get('role')

        post = posts.get(p['id'])
        if not post:
            post = {'id': p['id']}
            posts[p['id']] = post
            db['posts'].append(post)
            added += 1
        post.update({
            'title': p.get('title') or '',
            'content': p.get('content') or '',
            'category': p.get('category') or 'General',
            'category_id': p.get('category_id') or 1,
            'flair': p.get('flair') or '',
            'user_id': uid,
            'votes': p.get('votes') or 0,
            'comments': p.get('comments') or 0,
            'views': p.get('views') or 0,
            'created_at': p.get('created_at') or post.get('created_at'),
            'pinned': bool(p.get('pinned')),
            'locked': bool(p.get('locked')),
            'spoiler': bool(p.get('spoiler')),
            'slug': p.get('slug') or post.get('slug') or rid(6),
            'media': p.get('media') or [],
            'anime': p.get('anime'),
            'top_order': order
        })
    json.dump(db, open(DB, 'w'), indent=1)
    print('top posts', len(payload.get('posts', [])), 'new', added, 'users', len(db['users']), 'posts', len(db['posts']))


if __name__ == '__main__':
    main()
