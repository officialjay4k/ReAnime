import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type Server } from 'node:http';

/**
 * A store that refuses must stop being asked. Production's Upstash token started
 * answering 403 while Postgres held the whole document; every request paid another
 * round trip to a store that would never answer, and the site served an empty one.
 * The stub here is a real HTTP server, not a mock client, so the 403 travels the
 * same path Upstash uses.
 */
let server: Server;
let hits = 0;
let store: typeof import('$lib/server/doc-store');

beforeAll(async () => {
	server = createServer((req, res) => {
		hits += 1;
		res.writeHead(403, { 'content-type': 'application/json' });
		res.end(JSON.stringify({ error: 'WRONGPASS invalid token' }));
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as { port: number };
	process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${port}`;
	process.env.UPSTASH_REDIS_REST_TOKEN = 'stale';
	process.env.STORE_REDIS_ENABLED = 'true';
	delete process.env.REANIME_TEST_STORE;
	// No Postgres either: this file is about Redis refusing, and a real database
	// connection here would be a test that bills for someone else's data.
	delete process.env.DATABASE_URL;
	store = await import('$lib/server/doc-store');
});

afterAll(() => {
	server.close();
	delete process.env.UPSTASH_REDIS_REST_URL;
	delete process.env.UPSTASH_REDIS_REST_TOKEN;
	delete process.env.STORE_REDIS_ENABLED;
});

describe('a refusing redis', () => {
	it('is what the deployment asked for, and is used while it answers', () => {
		expect(store.storePreference()).toBe('redis');
		expect(store.storeBackend()).toBe('redis');
		expect(store.storeFailedOver()).toBe(false);
	});

	it('pins the isolate to the floor store after one refusal', async () => {
		const before = hits;
		const result = await store.loadDoc().catch(() => null);
		expect(result).toBeNull();
		expect(hits).toBe(before + 1);
		expect(store.storeFailedOver()).toBe(true);
		// No Postgres is configured in this test, so the effective backend is nothing:
		// the point is that Redis stopped being the answer.
		expect(store.storePreference()).toBe('redis');
		expect(store.storeBackend()).toBe('none');
	});

	it('does not ask the refusing store again', async () => {
		const before = hits;
		await store.loadDoc().catch(() => null);
		await store.loadDoc().catch(() => null);
		expect(hits).toBe(before);
	});
});
