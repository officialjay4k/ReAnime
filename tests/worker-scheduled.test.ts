import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { runScheduledBackup, scheduled, snapshotStore } from '../workers/scheduled-backup.js';

/**
 * The cron in wrangler.toml used to fire into a worker with no `scheduled` export,
 * so nothing was ever backed up. This drives the real module against a stub of the
 * Upstash REST API and an in-memory bucket, and checks the object it writes is the
 * envelope the TypeScript restore path expects: gzipped, with keys, sha256 and
 * per-key ttl, so a restore can tell what was expiring.
 */

const DOC = JSON.stringify({ users: [{ id: 'u1' }], comments: [] });

function stubStore(keys: Record<string, { type: string; value: string; ttl: number }>) {
	return vi.fn(async (_url: string, init: RequestInit) => {
		const [command, ...args] = JSON.parse(String(init.body)) as string[];
		let result: unknown = null;
		if (command === 'SCAN') {
			result = ['0', Object.keys(keys)];
		} else if (command === 'TYPE') {
			result = keys[args[0]]?.type ?? 'none';
		} else if (command === 'TTL') {
			result = keys[args[0]]?.ttl ?? -2;
		} else if (command === 'GET') {
			result = keys[args[0]]?.value ?? null;
		}
		return new Response(JSON.stringify({ result }), { status: 200 });
	});
}

function fakeBucket() {
	const objects = new Map<string, Uint8Array>();
	return {
		objects,
		put: vi.fn(async (key: string, body: Uint8Array) => {
			objects.set(key, body);
			return { key };
		}),
		list: vi.fn(async ({ prefix }: { prefix: string }) => ({
			objects: [...objects.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key }))
		})),
		delete: vi.fn(async (key: string) => {
			objects.delete(key);
		})
	};
}

const env = (bucket: ReturnType<typeof fakeBucket>) => ({
	MEDIA: bucket,
	UPSTASH_REDIS_REST_URL: 'https://redis.example',
	UPSTASH_REDIS_REST_TOKEN: 'token'
});

beforeEach(() => {
	vi.stubGlobal(
		'fetch',
		stubStore({
			'reanime:doc:1': { type: 'string', value: DOC, ttl: -1 },
			'reanime:session:abc': { type: 'string', value: '{"user":"u1"}', ttl: 2_592_000 }
		})
	);
});

afterEach(() => vi.unstubAllGlobals());

describe('scheduled store backup', () => {
	it('reads the keyspace with types and ttls', async () => {
		const snap = await snapshotStore(env(fakeBucket()) as never);
		expect(snap.key_count).toBe(2);
		expect(snap.keys.map((row: { key: string }) => row.key)).toEqual([
			'reanime:doc:1',
			'reanime:session:abc'
		]);
		expect(snap.keys.find((row: { key: string }) => row.key.includes('session'))?.ttl).toBe(
			2_592_000
		);
	});

	it('writes a gzipped envelope that a restore can read', async () => {
		const bucket = fakeBucket();
		const report = await runScheduledBackup(env(bucket) as never);
		expect(report.ok).toBe(true);
		const stored = bucket.objects.get(report.key ?? '');
		expect(stored).toBeDefined();
		const envelope = JSON.parse(gunzipSync(Buffer.from(stored!)).toString('utf8'));
		expect(envelope.keys).toHaveLength(2);
		expect(envelope.sha256).toBe(report.sha256);
		expect(envelope.keys.some((row: { key: string }) => row.key === 'reanime:doc:1')).toBe(true);
	});

	it('reports which keys were expiring', async () => {
		const report = await runScheduledBackup(env(fakeBucket()) as never);
		expect(report.expiring).toEqual(['reanime:session:abc']);
	});

	it('refuses an empty store rather than rotating a good copy out', async () => {
		vi.stubGlobal('fetch', stubStore({}));
		const bucket = fakeBucket();
		const report = await runScheduledBackup(env(bucket) as never);
		expect(report.ok).toBe(false);
		expect(report.reason).toContain('no keys');
		expect(bucket.put).not.toHaveBeenCalled();
	});

	it('refuses a store with no document key', async () => {
		vi.stubGlobal(
			'fetch',
			stubStore({
				'reanime:session:abc': { type: 'string', value: '{}', ttl: 60 }
			})
		);
		const report = await runScheduledBackup(env(fakeBucket()) as never);
		expect(report.ok).toBe(false);
		expect(report.reason).toContain('no document key');
	});

	it('keeps only the newest copies', async () => {
		const bucket = fakeBucket();
		for (let i = 0; i < 33; i++)
			bucket.objects.set(
				`backups/store/2026-01-01T00-00-${String(i).padStart(2, '0')}.json.gz`,
				new Uint8Array([1])
			);
		const report = await runScheduledBackup(env(bucket) as never);
		const remaining = [...bucket.objects.keys()].filter((key) => key.startsWith('backups/store/'));
		expect(remaining.length).toBe(30);
		expect(report.pruned).toBeGreaterThan(0);
	});

	it('does nothing without an R2 binding, and says so', async () => {
		const report = await runScheduledBackup({} as never);
		expect(report.ok).toBe(false);
		expect(report.reason).toBe('no MEDIA binding');
	});

	it('the handler waits on the work and never throws out of the event', async () => {
		const bucket = fakeBucket();
		const waited: Promise<unknown>[] = [];
		await scheduled({} as never, env(bucket) as never, {
			waitUntil: (p: Promise<unknown>) => waited.push(p)
		});
		expect(waited).toHaveLength(1);
		await waited[0];
		expect(bucket.put).toHaveBeenCalled();

		// A store failure is logged, not rethrown: a cron that throws is a page at 3am.
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ error: 'down' }), { status: 500 }))
		);
		const waited2: Promise<unknown>[] = [];
		await scheduled({} as never, env(fakeBucket()) as never, {
			waitUntil: (p: Promise<unknown>) => waited2.push(p)
		});
		await expect(waited2[0]).resolves.toBeUndefined();
	});
});
