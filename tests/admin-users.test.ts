import { describe, expect, it } from 'vitest';
import { dispatch } from '../src/lib/server/api';
import { db } from '../src/lib/server/db';
import { TOKEN_COOKIE, createSession } from '../src/lib/server/store';
import type { Cookies } from '@sveltejs/kit';

/**
 * `/admin/users` clamps its page and its limit, and `total` is the count of every
 * member rather than the size of the page it just cut: a pager that read the page
 * size would show "50 of 50" on a table of 60.
 */
const asCookies = (token: string): Cookies =>
	({
		get: (name: string) => (name === TOKEN_COOKIE ? token : undefined),
		set: () => {},
		delete: () => {},
		getAll: () => [],
		serialize: () => ''
	}) as unknown as Cookies;

const call = async (path: string, token: string) => {
	const url = new URL(`http://localhost${path}`);
	const response = await dispatch(
		new Request(url, { headers: { cookie: `${TOKEN_COOKIE}=${token}` } }),
		url,
		asCookies(token)
	);
	return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

describe('/api/v1/admin/users', () => {
	it('reports the whole table and clamps the page', async () => {
		const store = db();
		store.users.push({
			id: 'admin-fixture',
			username: 'admin-fixture',
			email: 'admin@reanime.local',
			password: 'x',
			role: 'Admin',
			level: 1,
			xp: 0,
			created_at: new Date().toISOString()
		} as (typeof store.users)[number]);
		const token = createSession('admin-fixture');

		const page = await call('/api/v1/admin/users?page=1&limit=10', token);
		expect(page.status).toBe(200);
		const users = page.body.users as unknown[];
		expect(users.length).toBe(Math.min(10, store.users.length));
		expect(page.body.total).toBe(store.users.length);

		const clamped = await call('/api/v1/admin/users?page=1&limit=100000', token);
		expect((clamped.body.users as unknown[]).length).toBeLessThanOrEqual(100);
	});
});
