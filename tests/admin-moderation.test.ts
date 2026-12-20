import { describe, expect, it } from 'vitest';
import { dispatch } from '../src/lib/server/api';
import { db, hashPassword, save } from '../src/lib/server/db';
import { TOKEN_COOKIE, createSession } from '../src/lib/server/store';
import type { Cookies } from '@sveltejs/kit';

/**
 * Moderation has to bite on the next request, not when a cookie expires.
 *
 * A ban deletes the account's sessions and is re-checked on every read, so a
 * signed-in tab is signed out the moment the ban lands, and a closed request
 * leaves the queue the admin works from.
 */
const asCookies = (token: string): Cookies =>
	({
		get: (name: string) => (name === TOKEN_COOKIE ? token : undefined),
		set: () => {},
		delete: () => {},
		getAll: () => [],
		serialize: () => ''
	}) as unknown as Cookies;

const call = async (
	path: string,
	options: { token?: string; method?: string; body?: unknown } = {}
) => {
	const url = new URL(`http://localhost${path}`);
	const headers: Record<string, string> = { 'content-type': 'application/json' };
	if (options.token) headers.cookie = `${TOKEN_COOKIE}=${options.token}`;
	const response = await dispatch(
		new Request(url, {
			method: options.method ?? 'GET',
			headers,
			body: options.body === undefined ? undefined : JSON.stringify(options.body)
		}),
		url,
		asCookies(options.token ?? '')
	);
	const text = await response.text();
	return { status: response.status, body: text ? JSON.parse(text) : null };
};

type Store = ReturnType<typeof db>;

/** Fixtures are written through the store: `db()` reloads from the file when its
 *  mtime moves, which would drop a push that never reached disk. */
const member = (store: Store, id: string, role: 'Admin' | 'Mod' | 'User' = 'User') => {
	store.users.push({
		id,
		username: id,
		email: `${id}@reanime.local`,
		password: hashPassword('probe-pass'),
		role,
		level: 1,
		xp: 0,
		created_at: new Date().toISOString()
	} as Store['users'][number]);
	save();
	return createSession(id);
};

const signIn = (identifier: string) =>
	call('/api/v1/auth/login', {
		method: 'POST',
		body: { identifier, password: 'probe-pass' }
	});

describe('admin bans', () => {
	it('drops the sessions a ban lands on and refuses the next login', async () => {
		const store = db();
		const admin = member(store, 'ban-admin', 'Admin');
		const victim = member(store, 'ban-victim');

		expect((await call('/api/v1/watchlist', { token: victim })).status).toBe(200);

		const banned = await call('/api/v1/admin/users/ban-victim/ban', {
			token: admin,
			method: 'POST',
			body: { banned: true, reason: 'spam' }
		});
		expect(banned.status).toBe(200);
		expect(banned.body.banned).toBe(true);

		expect((await call('/api/v1/watchlist', { token: victim })).status).toBe(401);

		const denied = await signIn('ban-victim');
		expect(denied.status).toBe(403);
		expect(String(denied.body.message ?? '')).toContain('spam');

		const lifted = await call('/api/v1/admin/users/ban-victim/ban', {
			token: admin,
			method: 'DELETE',
			body: { banned: false }
		});
		expect(lifted.status).toBe(200);
		expect((await signIn('ban-victim')).status).toBe(200);
	});

	it('refuses a self-ban', async () => {
		const store = db();
		const admin = member(store, 'self-ban-admin', 'Admin');
		const res = await call('/api/v1/admin/users/self-ban-admin/ban', {
			token: admin,
			method: 'POST',
			body: { banned: true }
		});
		expect(res.status).toBe(400);
	});

	it('keeps a plain member out of the ban endpoint', async () => {
		const store = db();
		const actor = member(store, 'plain-actor');
		member(store, 'plain-target');
		const res = await call('/api/v1/admin/users/plain-target/ban', {
			token: actor,
			method: 'POST',
			body: { banned: true }
		});
		expect([401, 403]).toContain(res.status);
	});
});

describe('comment moderation', () => {
	it('hides a comment and lists it under the hidden filter', async () => {
		const store = db();
		const admin = member(store, 'mod-admin', 'Admin');
		member(store, 'mod-author');
		store.comments.push({
			id: 'mod-comment',
			target_type: 'anime',
			target_id: 'moderation-probe',
			user_id: 'mod-author',
			body: 'hide me',
			parent_id: null,
			likes: 0,
			created_at: new Date().toISOString(),
			pinned: false,
			hidden: false,
			spoiler: false
		});
		save();

		const hidden = await call('/api/v1/admin/comments/mod-comment/hide', {
			token: admin,
			method: 'POST',
			body: { hidden: true }
		});
		expect(hidden.status).toBe(200);
		expect(hidden.body.hidden).toBe(true);

		const listed = await call('/api/v1/admin/comments?filter=hidden', { token: admin });
		expect(
			(listed.body.comments as { id: string }[]).some((row) => row.id === 'mod-comment')
		).toBe(true);

		const restored = await call('/api/v1/admin/comments/mod-comment/hide', {
			token: admin,
			method: 'POST',
			body: { hidden: false }
		});
		expect(restored.body.hidden).toBe(false);
	});
});

describe('request approval', () => {
	it('takes an approved request out of the queue and tells the requester', async () => {
		const store = db();
		const admin = member(store, 'req-admin', 'Admin');
		member(store, 'req-requester');
		store.requests.push({
			id: 'req-moderation',
			user_id: 'req-requester',
			anime_id: 'moderation-probe',
			anilist_id: 990001,
			title: 'Moderation Probe',
			status: 'PENDING',
			created_at: new Date().toISOString()
		} as Store['requests'][number]);
		save();

		const before = await call('/api/v1/admin/requests', { token: admin });
		expect(
			(before.body.requests as { anime_id: string }[]).some(
				(row) => row.anime_id === 'moderation-probe'
			)
		).toBe(true);

		const settled = await call('/api/v1/admin/requests/moderation-probe/settle', {
			token: admin,
			method: 'POST',
			body: { action: 'approve' }
		});
		expect(settled.status).toBe(200);
		expect(settled.body.action).toBe('approve');

		const after = await call('/api/v1/admin/requests', { token: admin });
		expect(
			(after.body.requests as { anime_id: string }[]).some(
				(row) => row.anime_id === 'moderation-probe'
			)
		).toBe(false);

		const notes = db().notifications.filter((n) => n.user_id === 'req-requester');
		expect(notes.length).toBeGreaterThan(0);
	});
});
