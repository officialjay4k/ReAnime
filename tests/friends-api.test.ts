import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
import { dispatch } from '../src/lib/server/api';
import { challenge, issueToken } from '../src/lib/server/human';
import { TOKEN_COOKIE } from '../src/lib/server/store';

/**
 * The friend lifecycle over the real router and the real store, so a change to
 * the handlers is caught here rather than in a browser run: add, accept, list,
 * remove, and the refusals around each.
 */

const jar = (token: string | null) =>
	({
		get: (name: string) => (name === TOKEN_COOKIE ? (token ?? undefined) : undefined),
		getAll: () => [],
		set: () => {},
		delete: () => {},
		serialize: () => ''
	}) as unknown as Cookies;

const call = async (
	token: string | null,
	path: string,
	init: { method?: string; body?: unknown; ip?: string } = {}
) => {
	const url = new URL(`http://local/api/v1${path}`);
	const request = new Request(url, {
		method: init.method ?? 'GET',
		headers: {
			'content-type': 'application/json',
			// Signups are rate limited per address; each fake client gets its own.
			...(init.ip ? { 'cf-connecting-ip': init.ip } : {})
		},
		body: init.body === undefined ? undefined : JSON.stringify(init.body)
	});
	const response = await dispatch(request, url, jar(token));
	return { status: response.status, body: await response.json() };
};

let seq = 0;
const signup = async (): Promise<{ token: string; username: string }> => {
	const name = `probe${++seq}${Date.now().toString(36).slice(-4)}`;
	const chal = challenge();
	const res = await call(null, '/auth/signup', {
		method: 'POST',
		ip: `203.0.113.${seq}`,
		body: {
			email: `${name}@example.test`,
			username: name,
			password: 'friends-pass-1234',
			human: { challenge: chal.challenge, token: issueToken(chal.challenge) }
		}
	});
	expect(res.status).toBe(200);
	return { token: res.body.token as string, username: name };
};

// A request row names the sender as `from`; a friend row names them `username`.
const names = (rows: { username?: string; from?: string }[]) =>
	rows.map((r) => r.username ?? r.from ?? '').sort();

describe('friends over the router', () => {
	it('adds, accepts, lists and removes a friend', async () => {
		const anna = await signup();
		const ben = await signup();

		const asked = await call(anna.token, '/friends/add', {
			method: 'POST',
			body: { username: ben.username }
		});
		expect(asked.status).toBe(200);
		expect(asked.body.status).toBe('pending');

		const pending = await call(ben.token, '/friends/requests');
		expect(names(pending.body.incoming)).toEqual([anna.username]);

		const accepted = await call(ben.token, '/friends/accept', {
			method: 'POST',
			body: { username: anna.username }
		});
		expect(accepted.status).toBe(200);

		const mine = await call(anna.token, '/friends');
		expect(names(mine.body.friends)).toEqual([ben.username]);
		expect(mine.body.total).toBe(1);

		const removed = await call(anna.token, '/friends/remove', {
			method: 'POST',
			body: { username: ben.username }
		});
		expect(removed.status).toBe(200);
		expect(removed.body.removed).toBe('accepted');

		expect(names((await call(anna.token, '/friends')).body.friends)).toEqual([]);
		expect(names((await call(ben.token, '/friends')).body.friends)).toEqual([]);
	});

	it('lets the person who was asked withdraw by removing', async () => {
		const anna = await signup();
		const ben = await signup();
		await call(anna.token, '/friends/add', { method: 'POST', body: { username: ben.username } });

		const withdrawn = await call(ben.token, '/friends/remove', {
			method: 'POST',
			body: { username: anna.username }
		});
		expect(withdrawn.status).toBe(200);
		expect(withdrawn.body.removed).toBe('pending');
		expect((await call(ben.token, '/friends/requests')).body.incoming).toEqual([]);
	});

	it('refuses to remove someone who is not a friend', async () => {
		const anna = await signup();
		const ben = await signup();
		const res = await call(anna.token, '/friends/remove', {
			method: 'POST',
			body: { username: ben.username }
		});
		expect(res.status).toBe(404);
		expect(res.body.success).toBe(false);
	});

	it('refuses to remove a member who does not exist', async () => {
		const anna = await signup();
		const res = await call(anna.token, '/friends/remove', {
			method: 'POST',
			body: { username: 'nobody-here' }
		});
		expect(res.status).toBe(404);
	});

	it('needs a session to remove', async () => {
		// authed() raises rather than returning, and the adapter turns that into the
		// 401 response; the raised error carries the status the member would see.
		await expect(
			call(null, '/friends/remove', { method: 'POST', body: { username: 'anyone' } })
		).rejects.toMatchObject({ status: 401 });
	});
});
