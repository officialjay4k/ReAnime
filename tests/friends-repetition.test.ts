import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

describe('friends under repetition', () => {
	it(
		'keeps the pending request through every accept',
		async () => {
			for (let i = 0; i < 8; i++) {
				const anna = await signup();
				const ben = await signup();
				const asked = await call(anna.token, '/friends/add', {
					method: 'POST',
					body: { username: ben.username }
				});
				expect(asked.status, `add ${i}`).toBe(200);
				const accepted = await call(ben.token, '/friends/accept', {
					method: 'POST',
					body: { username: anna.username }
				});
				expect(accepted.status, `accept ${i}`).toBe(200);
			}
		},
		120_000
	);
});
