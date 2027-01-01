import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';
import { db } from '../src/lib/server/db';

/**
 * Signup answers `{ success: true, token }`, so clients read `success` before the
 * token. Login used to answer `{ message, token }` without the flag, and every
 * client that checked it treated a good password as a failure.
 */
describe('signing in', () => {
	it('answers the same success flag signup does', async () => {
		const { username } = await signup();
		const user = db().users.find((row) => row.username === username);
		const res = await call(null, '/auth/login', {
			method: 'POST',
			ip: '203.0.113.240',
			body: { identifier: username, password: 'probe-pass-1234' }
		});
		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.token).toEqual(expect.any(String));
		expect(res.body.user_id).toBe(user?.id);
	});

	it('still refuses a wrong password without the flag', async () => {
		const { username } = await signup();
		const res = await call(null, '/auth/login', {
			method: 'POST',
			ip: '203.0.113.241',
			body: { identifier: username, password: 'not-the-password' }
		});
		expect(res.status).toBe(401);
		expect(res.body.success).toBe(false);
	});
});
