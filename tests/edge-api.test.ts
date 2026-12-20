import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLAG_DEFAULTS, edge } from '../src/lib/server/edge/app';
import { turnstileGate, verifyTurnstile } from '../src/lib/server/turnstile';

const call = (
	path: string,
	init?: RequestInit,
	env: Record<string, unknown> = {},
	pending: Promise<unknown>[] = []
) =>
	edge.fetch(
		new Request(`http://local${path}`, init),
		env as never,
		{
			waitUntil: (work: Promise<unknown>) => pending.push(work)
		} as never
	);

const kv = (initial: Record<string, string> = {}) => {
	const store = new Map(Object.entries(initial));
	return {
		store,
		async get(key: string) {
			return store.get(key) ?? null;
		},
		async put(key: string, value: string) {
			store.set(key, value);
		}
	};
};

describe('edge health', () => {
	it('says node when no bindings are present', async () => {
		const body = await (await call('/api/edge/health')).json();
		expect(body.runtime).toBe('node');
		expect(body.bindings).toEqual({ flags: false, media: false, cache: false, turnstile: false });
	});

	it('says worker when a binding is present', async () => {
		const body = await (await call('/api/edge/health', undefined, { FLAGS: kv() })).json();
		expect(body.runtime).toBe('worker');
		expect(body.bindings.flags).toBe(true);
	});
});

describe('edge flags', () => {
	it('serves the defaults with no KV', async () => {
		const body = await (await call('/api/edge/flags')).json();
		expect(body.flags).toEqual(FLAG_DEFAULTS);
	});

	it('merges a KV override over the defaults', async () => {
		const binding = kv({ flags: JSON.stringify({ 'chat.enabled': false }) });
		const body = await (await call('/api/edge/flags', undefined, { FLAGS: binding })).json();
		expect(body.flags['chat.enabled']).toBe(false);
		expect(body.flags['shop.enabled']).toBe(true);
	});

	it('survives malformed KV content', async () => {
		const binding = kv({ flags: '{not json' });
		const body = await (await call('/api/edge/flags', undefined, { FLAGS: binding })).json();
		expect(body.flags).toEqual(FLAG_DEFAULTS);
	});

	it('refuses a write without the token', async () => {
		const response = await call('/api/edge/flags', { method: 'PUT', body: '{}' }, { FLAGS: kv() });
		expect(response.status).toBe(403);
	});

	it('refuses an unknown flag name', async () => {
		const response = await call(
			'/api/edge/flags',
			{
				method: 'PUT',
				headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
				body: JSON.stringify({ 'not.a.flag': true })
			},
			{ FLAGS: kv(), FLAGS_TOKEN: 'secret' }
		);
		expect(response.status).toBe(400);
	});

	it('stores a known flag', async () => {
		const binding = kv();
		const response = await call(
			'/api/edge/flags',
			{
				method: 'PUT',
				headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
				body: JSON.stringify({ 'signup.turnstile': true })
			},
			{ FLAGS: binding, FLAGS_TOKEN: 'secret' }
		);
		expect(response.status).toBe(200);
		expect(JSON.parse(binding.store.get('flags')!)).toEqual({ 'signup.turnstile': true });
	});
});

describe('edge search', () => {
	it('returns nothing for a one-letter query', async () => {
		const body = await (await call('/api/edge/search?q=n')).json();
		expect(body.results).toEqual([]);
	});

	it('finds a title and shapes the row', async () => {
		const body = await (await call('/api/edge/search?q=naruto')).json();
		expect(body.results.length).toBeGreaterThan(0);
		expect(Object.keys(body.results[0]).sort()).toEqual(['poster', 'slug', 'title', 'year']);
	});

	it('uses the KV copy on the second call', async () => {
		const binding = kv();
		const first = await (
			await call('/api/edge/search?q=naruto', undefined, { CACHE: binding })
		).json();
		expect(first.cached).toBeUndefined();
		const second = await (
			await call('/api/edge/search?q=naruto', undefined, { CACHE: binding })
		).json();
		expect(second.cached).toBe(true);
		expect(second.results).toEqual(first.results);
	});
});

describe('edge media', () => {
	it('refuses a key outside the served prefixes', async () => {
		const response = await call('/api/edge/media/secrets/env', undefined, { MEDIA: {} });
		expect(response.status).toBe(404);
	});

	it('refuses traversal', async () => {
		const response = await call('/api/edge/media/avatars/../../etc/passwd', undefined, {
			MEDIA: {}
		});
		expect(response.status).toBe(404);
	});

	it('reports a missing binding instead of pretending', async () => {
		const response = await call('/api/edge/media/avatars/a.png');
		expect(response.status).toBe(501);
	});

	it('streams an object with its content type', async () => {
		const media = {
			async get() {
				return {
					body: new Blob(['png']).stream(),
					httpMetadata: { contentType: 'image/png' }
				};
			}
		};
		const response = await call('/api/edge/media/avatars/a.png', undefined, { MEDIA: media });
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('image/png');
		expect(await response.text()).toBe('png');
	});
});

describe('turnstile', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('reports that verification is off when there is no secret', async () => {
		expect(await verifyTurnstile('token', '')).toEqual({ ok: false, reason: 'not-configured' });
	});

	it('rejects a missing token before calling out', async () => {
		const fetchSpy = vi.fn();
		vi.stubGlobal('fetch', fetchSpy);
		expect(await verifyTurnstile('', 'secret')).toEqual({ ok: false, reason: 'missing-token' });
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('accepts what Cloudflare accepts', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ success: true })))
		);
		expect(await verifyTurnstile('token', 'secret', '1.2.3.4')).toEqual({ ok: true });
	});

	it('rejects what Cloudflare rejects', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ success: false })))
		);
		expect(await verifyTurnstile('token', 'secret')).toEqual({ ok: false, reason: 'rejected' });
	});

	it('fails closed when Cloudflare is unreachable', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new Error('network');
			})
		);
		expect(await verifyTurnstile('token', 'secret')).toEqual({ ok: false, reason: 'unreachable' });
	});
});

describe('turnstile gate', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('is off with no secret, so signup keeps working', async () => {
		expect(await turnstileGate({}, '')).toEqual({ required: false });
	});

	it('passes a token Cloudflare accepts', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ success: true })))
		);
		expect(await turnstileGate({ turnstile: 'tok' }, 'secret')).toEqual({
			required: true,
			ok: true
		});
	});

	it('refuses with the reason when the token is missing', async () => {
		expect(await turnstileGate({}, 'secret')).toEqual({
			required: true,
			ok: false,
			reason: 'missing-token'
		});
	});
});

describe('turnstile flag', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('stays off when the deployment has no keys', async () => {
		vi.stubEnv('TURNSTILE_SITE_KEY', '');
		vi.stubEnv('TURNSTILE_SECRET', '');
		const res = await edge.request('/api/edge/flags');
		const body = (await res.json()) as { flags: Record<string, boolean>; turnstileSiteKey: string };
		expect(body.flags['signup.turnstile']).toBe(false);
		expect(body.turnstileSiteKey).toBe('');
	});

	it('turns on and publishes the site key when both are configured', async () => {
		vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
		vi.stubEnv('TURNSTILE_SECRET', 'secret');
		const res = await edge.request('/api/edge/flags');
		const body = (await res.json()) as { flags: Record<string, boolean>; turnstileSiteKey: string };
		expect(body.flags['signup.turnstile']).toBe(true);
		expect(body.turnstileSiteKey).toBe('site-key');
	});

	it('keeps the flag off when only the site key is present', async () => {
		vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
		vi.stubEnv('TURNSTILE_SECRET', '');
		const res = await edge.request('/api/edge/flags');
		const body = (await res.json()) as { flags: Record<string, boolean> };
		expect(body.flags['signup.turnstile']).toBe(false);
	});
});
