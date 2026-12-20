import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * The friend lifecycle over the real router and the real store, so a change to
 * the handlers is caught here rather than in a browser run: add, accept, list,
 * remove, and the refusals around each.
 */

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
		// The router answers a guard's 401 as JSON, so a client that parses the body
		// gets `{success:false, message}` rather than the HTML error page.
		const res = await call(null, '/friends/remove', {
			method: 'POST',
			body: { username: 'anyone' }
		});
		expect(res.status).toBe(401);
		expect(res.body.success).toBe(false);
	});
});
