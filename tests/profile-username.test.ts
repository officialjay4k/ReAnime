import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * The handle rule lives in one place now. Signup once accepted anything three
 * characters or longer while the profile form demanded three to ten letters or
 * digits, so an account registered as `perf-probe` could sign in but never save
 * its own profile: the form posts the handle back and the handler refused it.
 */

let seq = 0;
const unique = (prefix: string) => `${prefix}${++seq}${Date.now().toString(36).slice(-3)}`;

describe('the username rule', () => {
	it('lets a dashed handle keep saving its profile', async () => {
		const member = await signup();
		const handle = unique('perf-probe-');
		const renamed = await call(member.token, '/user/profile', {
			method: 'PATCH',
			body: { username: handle, display_name: 'Perf Probe' }
		});
		expect(renamed.status).toBe(200);
		expect(renamed.body.success).toBe(true);
		expect(renamed.body.user.username).toBe(handle);
		expect(renamed.body.user.displayName).toBe('Perf Probe');
	});

	it('accepts dots and underscores too', async () => {
		const member = await signup();
		const handle = unique('aria_nights.');
		const renamed = await call(member.token, '/user/profile', {
			method: 'PATCH',
			body: { username: handle }
		});
		expect(renamed.status).toBe(200);
		expect(renamed.body.user.username).toBe(handle);
	});

	it('refuses spaces and stray punctuation on both paths', async () => {
		const member = await signup();
		for (const bad of ['two words', 'semi;colon', 'x', 'a'.repeat(21)]) {
			const res = await call(member.token, '/user/profile', {
				method: 'PATCH',
				body: { username: bad }
			});
			expect(res.status, bad).toBe(400);
			expect(res.body.success).toBe(false);
		}

		const atSignup = await call(null, '/auth/signup', {
			method: 'POST',
			ip: '203.0.113.240',
			body: {
				email: 'badname@example.test',
				username: 'bad name',
				password: 'probe-pass-1234',
				human: { challenge: 'x', token: 'y' }
			}
		});
		expect(atSignup.status).toBe(400);
	});

	it('refuses a handle another member already holds', async () => {
		const anna = await signup();
		const ben = await signup();
		const res = await call(ben.token, '/user/profile', {
			method: 'PATCH',
			body: { username: anna.username }
		});
		expect(res.status).toBe(409);
	});

	it('leaves the display name free-form', async () => {
		const member = await signup();
		const res = await call(member.token, '/user/profile', {
			method: 'PATCH',
			body: { display_name: 'Aria of the Nine Nights' }
		});
		expect(res.status).toBe(200);
		expect(res.body.user.displayName).toBe('Aria of the Nine Nights');
	});

	it('reads a saved website back', async () => {
		const member = await signup();
		await call(member.token, '/user/profile', {
			method: 'PATCH',
			body: { website: 'https://example.test/aria' }
		});
		const me = await call(member.token, '/user');
		expect(me.body.user.website).toBe('https://example.test/aria');
	});
});
