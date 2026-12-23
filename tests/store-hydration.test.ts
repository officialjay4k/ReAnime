import { describe, it, expect, beforeAll } from 'vitest';

/**
 * A store that cannot be reached must leave the isolate looking empty, not looking
 * hydrated: the earlier `loaded = cache !== null` made one failed load permanent,
 * and production served an empty member list as "UP" while the document sat in
 * Postgres with four accounts in it. Running against a port nothing listens on is
 * the real failure (a refused socket), not a mock of one.
 */
describe('store hydration after a failed load', () => {
	let db: typeof import('$lib/server/db');

	beforeAll(async () => {
		delete process.env.REANIME_TEST_STORE;
		process.env.DATABASE_URL = 'postgres://probe:probe@127.0.0.1:1/reanime';
		process.env.PG_CONNECT_TIMEOUT = '400';
		process.env.PG_SCHEMA = 'reanime_hydration_probe';
		db = await import('$lib/server/db');
	});

	it('does not claim to be ready, and says why', async () => {
		await db.initStore();
		expect(db.storeReady()).toBe(false);
		const status = db.storeDiagnostics();
		expect(status.hydrated).toBe(false);
		expect(status.failure).toBeTruthy();
		// No password and no connection string may travel in the health answer.
		expect(status.failure).not.toContain('probe:probe');
		expect(status.failure).not.toMatch(/postgres:\/\//);
	});

	it('tries the database again on a later call instead of staying stuck', async () => {
		const before = db.storeDiagnostics().attempts;
		await new Promise((resolve) => setTimeout(resolve, 1_100));
		await db.initStore();
		expect(db.storeDiagnostics().attempts).toBeGreaterThan(before);
	});
});
