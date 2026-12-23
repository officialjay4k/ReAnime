import './isolate-data-dir';
import { describe, expect, it, vi } from 'vitest';

/**
 * A sign-in may only produce a cookie once the session row exists somewhere the next
 * request can read. When the floor refuses the insert, the old code answered 200 with
 * a cookie anyway: this isolate still knew the token, the next one did not, and the
 * member was logged out by a refresh. The contract is now "no row, no sign-in".
 */
vi.mock('$lib/server/pg', () => ({
	pgEnabled: () => true,
	schemaName: () => 'test',
	query: async (sql: string) => {
		if (/insert into .*sessions/i.test(sql)) throw new Error('connection refused');
		return [];
	}
}));

const store = await import('../src/lib/server/store');
const { db } = await import('../src/lib/server/db');

describe('creating a durable session', () => {
	it('throws instead of returning a token the floor never stored', async () => {
		const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
		await expect(store.createSessionDurable('user-x')).rejects.toBeInstanceOf(
			store.SessionWriteError
		);
		errors.mockRestore();
	});

	it('leaves no half-signed-in row behind', async () => {
		const before = db().sessions.length;
		const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
		await store.createSessionDurable('user-x').catch(() => null);
		errors.mockRestore();
		expect(db().sessions.length).toBe(before);
	});
});
