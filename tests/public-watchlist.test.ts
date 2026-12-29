import { describe, expect, it } from 'vitest';
import { dispatch } from '../src/lib/server/api';
import { db } from '../src/lib/server/db';
import { TOKEN_COOKIE } from '../src/lib/server/store';
import type { Cookies } from '@sveltejs/kit';

const asCookies = (token: string | null): Cookies =>
        ({
                get: (name: string) => (name === TOKEN_COOKIE && token ? token : undefined),
                set: () => {},
                delete: () => {},
                getAll: () => [],
                serialize: () => ''
        }) as unknown as Cookies;

const get = async (path: string) => {
        const url = new URL(`http://localhost${path}`);
        const response = await dispatch(new Request(url), url, asCookies(null));
        return { status: response.status, body: (await response.json()) as Record<string, any> };
};

const addMember = (id: string, extra: Record<string, unknown> = {}) => {
        const store = db();
        store.users.push({
                id,
                username: id,
                email: `${id}@reanime.local`,
                password: 'x',
                role: 'Member',
                level: 1,
                xp: 0,
                created_at: new Date().toISOString(),
                ...extra
        } as unknown as (typeof store.users)[number]);
        return store;
};

describe('/api/v1/public/<name>/watchlist', () => {
        it('carries each row status and the whole-list folder counts', async () => {
                const id = 'list-fixture';
                const store = addMember(id, { settings: { watchlistVisibility: 'public' } });
                const row = (anime: string, status: string) =>
                        ({
                                user_id: id,
                                anime_id: anime,
                                status,
                                score: 0,
                                progress: 0,
                                rewatch_count: 0,
                                notes: '',
                                is_private: false,
                                added_at: '2026-01-01T00:00:00.000Z',
                                updated_at: '2026-01-01T00:00:00.000Z'
                        }) as unknown as (typeof store.watchlist)[number];
                store.watchlist.push(
                        row('a1', 'Watching'),
                        row('a2', 'Watching'),
                        row('a3', 'Completed'),
                        row('a4', 'Planning'),
                        row('a5', 'Rewatching'),
                        row('a6', 'Paused'),
                        row('a7', 'Dropped')
                );

                const res = await get(`/api/v1/public/${id}/watchlist?limit=24`);
                expect(res.status).toBe(200);
                expect(res.body.total).toBe(7);
                expect(res.body.folderCounts).toMatchObject({
                        All: 7,
                        Watching: 2,
                        Rewatching: 1,
                        Planning: 1,
                        Completed: 1,
                        Paused: 1,
                        Dropped: 1
                });
                const statuses = res.body.data.map((entry: any) => entry.status).sort();
                expect(statuses).toEqual([
                        'Completed',
                        'Dropped',
                        'Paused',
                        'Planning',
                        'Rewatching',
                        'Watching',
                        'Watching'
                ]);
        });

        it('counts the whole list even when the page shows a window of it', async () => {
                const id = 'list-paged';
                const store = addMember(id, { settings: { watchlistVisibility: 'public' } });
                for (let index = 0; index < 30; index += 1) {
                        store.watchlist.push({
                                user_id: id,
                                anime_id: `paged-${index}`,
                                status: index < 5 ? 'Watching' : 'Planning',
                                score: 0,
                                progress: 0,
                                rewatch_count: 0,
                                notes: '',
                                is_private: false,
                                added_at: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
                                updated_at: '2026-01-01T00:00:00.000Z'
                        } as unknown as (typeof store.watchlist)[number]);
                }

                const res = await get(`/api/v1/public/${id}/watchlist?limit=24`);
                expect(res.body.data).toHaveLength(24);
                expect(res.body.total).toBe(30);
                expect(res.body.folderCounts).toMatchObject({ All: 30, Watching: 5, Planning: 25 });
        });

        it('shows every row even when an old row was marked private', async () => {
                const id = 'list-private-rows';
                const store = addMember(id, { settings: { watchlistVisibility: 'public' } });
                const base = {
                        user_id: id,
                        score: 0,
                        progress: 0,
                        rewatch_count: 0,
                        notes: '',
                        added_at: '2026-01-01T00:00:00.000Z',
                        updated_at: '2026-01-01T00:00:00.000Z'
                };
                store.watchlist.push(
                        { ...base, anime_id: 'shown', status: 'Watching', is_private: false } as never,
                        { ...base, anime_id: 'hidden', status: 'Watching', is_private: true } as never
                );

                const res = await get(`/api/v1/public/${id}/watchlist`);
                expect(res.body.data.map((entry: any) => entry.anime_id)).toEqual(['shown', 'hidden']);
        });

        it('treats a private setting as public and answers 404 for an unknown name', async () => {
                const id = 'list-private';
                addMember(id, { settings: { watchlistVisibility: 'private' } });
                expect((await get(`/api/v1/public/${id}/watchlist`)).status).toBe(200);
                expect((await get('/api/v1/public/nobody-here/watchlist')).status).toBe(404);
        });
});
