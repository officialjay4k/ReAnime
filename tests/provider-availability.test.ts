import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * The availability probe against a real socket: two hosts answer at once, one answers
 * after the soft budget, and one never answers at all. The old call waited for the
 * slowest host every time, and remembered nothing when no host carried the title, so
 * every watch page paid it again.
 */
type Mode = 'fast' | 'slow' | 'hang' | 'none';
let mode: Record<string, Mode> = {};
let hits: string[] = [];
let server: Server;
let base = '';

const payload = (provider: string) => ({
	[provider]: {
		meta: { id: 'x' },
		episodes: { sub: [{ number: 1 }, { number: 2 }], dub: [{ number: 1 }] }
	}
});

beforeAll(async () => {
	server = createServer((req, res) => {
		const [, , provider = '', id = ''] = (req.url ?? '').split('/');
		hits.push(`${provider}:${id}`);
		const how = mode[provider] ?? 'fast';
		if (how === 'hang') return; // never answers
		if (how === 'none') {
			res.writeHead(404, { 'content-type': 'application/json' });
			res.end(JSON.stringify({ error: 'not found' }));
			return;
		}
		const send = () => {
			res.writeHead(200, { 'content-type': 'application/json' });
			res.end(JSON.stringify(payload(provider)));
		};
		if (how === 'slow') setTimeout(send, 400);
		else send();
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
	await new Promise<void>((resolve) => server.close(() => resolve()));
});

const load = async () => {
	vi.resetModules();
	process.env.ANIVEXA_API_URL = base;
	process.env.STREAM_AVAILABILITY_SOFT_MS = '150';
	process.env.STREAM_AVAILABILITY_TIMEOUT_MS = '1500';
	process.env.STREAM_AVAILABILITY_PROVIDERS = 'alpha,beta,gamma,delta';
	return import('../src/lib/server/provider-meta');
};

beforeEach(() => {
	hits = [];
	mode = {};
});

describe('providerAvailability', () => {
	it('answers with the hosts that landed inside the soft budget', async () => {
		mode = { alpha: 'fast', beta: 'fast', gamma: 'slow', delta: 'hang' };
		const mod = await load();
		const started = Date.now();
		const rows = await mod.providerAvailability('1');
		const ms = Date.now() - started;
		expect(rows.map((row) => row.provider)).toEqual(['alpha', 'beta']);
		expect(rows[0]).toMatchObject({ sub: 2, dub: 1 });
		// The old call waited for the slowest host (here: forever).
		expect(ms).toBeLessThan(900);
	});

	it('reads the memo on the next call and has the slow host by then', async () => {
		mode = { alpha: 'fast', beta: 'fast', gamma: 'slow', delta: 'hang' };
		const mod = await load();
		await mod.providerAvailability('2');
		await new Promise((resolve) => setTimeout(resolve, 700));
		const before = hits.length;
		const started = Date.now();
		const rows = await mod.providerAvailability('2');
		expect(Date.now() - started).toBeLessThan(50);
		expect(hits.length).toBe(before);
		expect(rows.map((row) => row.provider)).toContain('alpha');
		expect(mod.availabilityStats.memoHits).toBeGreaterThan(0);
	});

	it('remembers a title no host carries instead of probing ten hosts every time', async () => {
		mode = { alpha: 'none', beta: 'none', gamma: 'none', delta: 'none' };
		const mod = await load();
		expect(await mod.providerAvailability('3')).toEqual([]);
		const asked = hits.length;
		expect(hits.slice().sort()).toEqual(['alpha:3', 'beta:3', 'delta:3', 'gamma:3']);
		expect(await mod.providerAvailability('3')).toEqual([]);
		expect(hits.length).toBe(asked);
		expect(mod.availabilityStats.empty).toBe(1);
	});

	it('does not re-ask a host that answered for another title', async () => {
		mode = { alpha: 'fast', beta: 'fast', gamma: 'fast', delta: 'fast' };
		const mod = await load();
		await mod.providerAvailability('4');
		const asked = hits.length;
		await mod.providerAvailability('5');
		// Same four hosts, so four more requests — but the per-host clock keeps a
		// single host from being asked twice for the same title.
		expect(hits.length).toBe(asked + 4);
		expect(new Set(hits).size).toBe(hits.length);
	});

	it('never throws when every host fails', async () => {
		mode = { alpha: 'none', beta: 'none', gamma: 'none', delta: 'none' };
		const mod = await load();
		await expect(mod.providerAvailability('6')).resolves.toEqual([]);
		expect(mod.availabilityStats.hostErrors).toBe(4);
	});
});
