import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type Server } from 'node:http';

/**
 * ug000027, the half an error cannot cover: a store that accepts the connection and
 * then says nothing. No rejection ever arrives, so the switch has to be driven by a
 * clock. The server below is real and simply never answers its request.
 */
let server: Server;
let store: typeof import('$lib/server/doc-store');

beforeAll(async () => {
	server = createServer(() => {
		// deliberately silent: the socket stays open and the response never comes
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as { port: number };
	process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${port}`;
	process.env.UPSTASH_REDIS_REST_TOKEN = 'fine';
	process.env.STORE_REDIS_ENABLED = 'true';
	process.env.STORE_FAILOVER_MS = '1200';
	delete process.env.REANIME_TEST_STORE;
	delete process.env.DATABASE_URL;
	store = await import('$lib/server/doc-store');
});

afterAll(() => {
	server.closeAllConnections?.();
	server.close();
	delete process.env.UPSTASH_REDIS_REST_URL;
	delete process.env.UPSTASH_REDIS_REST_TOKEN;
	delete process.env.STORE_REDIS_ENABLED;
	delete process.env.STORE_FAILOVER_MS;
});

describe('a silent redis', () => {
	it('is abandoned on the clock, not on an error', async () => {
		const started = Date.now();
		await store.loadDoc().catch(() => null);
		const spent = Date.now() - started;
		expect(spent).toBeLessThan(4_000);
		expect(store.storeFailedOver()).toBe(true);
	});

	it('stops being asked, so the next request is not slow', async () => {
		const started = Date.now();
		await store.loadDoc().catch(() => null);
		expect(Date.now() - started).toBeLessThan(200);
	});
});
