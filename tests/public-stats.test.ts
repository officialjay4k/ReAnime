import { describe, expect, it } from 'vitest';
import { dispatch } from '../src/lib/server/api';
import { db } from '../src/lib/server/db';
import { TOKEN_COOKIE, createSession } from '../src/lib/server/store';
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

describe('/api/v1/public/<name>/stats', () => {
	it('counts episodes, separate days, list states and the mean score', async () => {
		const id = 'stats-fixture';
		const store = addMember(id, { settings: { watchlistVisibility: 'public' } });
		store.progress.push(
			{
				id: 'p1',
				user_id: id,
				anime_id: 'a1',
				episode_id: 'e1',
				current_time: 0,
				duration: 1,
				server: 's',
				language: 'sub',
				updated_at: '2026-01-01T10:00:00.000Z'
			},
			{
				id: 'p2',
				user_id: id,
				anime_id: 'a1',
				episode_id: 'e2',
				current_time: 0,
				duration: 1,
				server: 's',
				language: 'sub',
				updated_at: '2026-01-01T11:00:00.000Z'
			},
			{
				id: 'p3',
				user_id: id,
				anime_id: 'a2',
				episode_id: 'e1',
				current_time: 0,
				duration: 1,
				server: 's',
				language: 'sub',
				updated_at: '2026-01-03T09:00:00.000Z'
			},
			{
				id: 'p4',
				user_id: 'someone-else',
				anime_id: 'a3',
				episode_id: 'e1',
				current_time: 0,
				duration: 1,
				server: 's',
				language: 'sub',
				updated_at: '2026-01-03T09:00:00.000Z'
			}
		);
		const row = (over: Record<string, unknown>) =>
			({
				user_id: id,
				anime_id: 'a1',
				status: 'watching',
				score: 0,
				progress: 0,
				rewatch_count: 0,
				notes: '',
				is_private: false,
				added_at: '2026-01-01T00:00:00.000Z',
				...over
			}) as unknown as (typeof store.watchlist)[number];
		store.watchlist.push(
			row({ anime_id: 'a1', status: 'completed', score: 8 }),
			row({ anime_id: 'a2', status: 'completed', score: 10 }),
			row({ anime_id: 'a3', status: 'watching', score: 0 }),
			row({ anime_id: 'a4', status: 'Planning' })
		);

		const res = await get(`/api/v1/public/${id}/stats`);
		expect(res.status).toBe(200);
		expect(res.body.episodesWatched).toBe(3);
		expect(res.body.daysWatched).toBe(2);
		expect(res.body.titlesScored).toBe(2);
		expect(res.body.meanScore).toBe(9);
		expect(res.body.inList).toMatchObject({
			watching: 1,
			completed: 2,
			planned: 1,
			paused: 0,
			dropped: 0,
			total: 4
		});
	});

	it('reports nothing rather than a guess for an empty account', async () => {
		const id = 'stats-empty';
		addMember(id, { settings: { watchlistVisibility: 'public' } });
		const res = await get(`/api/v1/public/${id}/stats`);
		expect(res.status).toBe(200);
		expect(res.body.episodesWatched).toBe(0);
		expect(res.body.daysWatched).toBe(0);
		expect(res.body.meanScore).toBeNull();
		expect(res.body.inList.total).toBe(0);
	});

	it('refuses a profile whose lists are private', async () => {
		const id = 'stats-private';
		addMember(id, { settings: { watchlistVisibility: 'private' } });
		const res = await get(`/api/v1/public/${id}/stats`);
		expect(res.status).toBe(403);
	});

	it('answers 404 for a name nobody holds', async () => {
		const res = await get('/api/v1/public/nobody-at-all/stats');
		expect(res.status).toBe(404);
	});
});
