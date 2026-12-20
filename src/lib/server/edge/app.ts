import { Hono } from 'hono';
import { search } from '$lib/server/store';
import { edgeMetrics } from '$lib/server/edge-cache';
import { verifyTurnstile } from '$lib/server/turnstile';
import { cachePolicy, proxyMedia, proxyPlaylist, resolveTarget } from '$lib/server/edge/stream';

/**
 * The edge surface: small, binding-shaped answers that should not go through
 * SvelteKit's page graph or the Postgres document at all. It is mounted from
 * `hooks.server.ts` before routing, so `/api/edge/*` costs one Hono match.
 *
 * Every binding is optional. The same code runs on a plain Node server (no KV,
 * no R2) and on the Worker (both present), and says which it is on `/health`
 * rather than pretending.
 */
export type EdgeBindings = {
	FLAGS?: {
		get(key: string): Promise<string | null>;
		put(key: string, value: string): Promise<void>;
	};
	MEDIA?: {
		get(
			key: string
		): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>;
		put(key: string, value: ArrayBuffer | ArrayBufferView, opts?: unknown): Promise<unknown>;
	};
	CACHE?: {
		get(key: string): Promise<string | null>;
		put(key: string, value: string, opts?: unknown): Promise<void>;
	};
	TURNSTILE_SECRET?: string;
	TURNSTILE_SITE_KEY?: string;
	FLAGS_TOKEN?: string;
};

export type EdgeEnv = { Bindings: EdgeBindings; Variables: { started: number } };

/** Defaults that apply when KV is absent or has no override. */
export const FLAG_DEFAULTS = {
	'watch.party': true,
	'community.posts': true,
	'chat.enabled': true,
	'shop.enabled': true,
	'signup.turnstile': false
} as const;

export type FlagName = keyof typeof FLAG_DEFAULTS;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }
	});

export const edge = new Hono<EdgeEnv>().basePath('/api/edge');

edge.get('/health', (c) =>
	json({
		ok: true,
		runtime: c.env?.MEDIA || c.env?.FLAGS ? 'worker' : 'node',
		bindings: {
			flags: Boolean(c.env?.FLAGS),
			media: Boolean(c.env?.MEDIA),
			cache: Boolean(c.env?.CACHE),
			turnstile: Boolean(c.env?.TURNSTILE_SECRET)
		},
		edge: { ...edgeMetrics },
		uptime_s: Math.round(process.uptime())
	})
);

/**
 * Feature flags. KV is the source when it exists; the defaults above are the
 * answer when it does not, so a missing binding degrades to "shipped features
 * on" instead of an empty page.
 */
edge.get('/flags', async (c) => {
	const flags: Record<string, boolean> = { ...FLAG_DEFAULTS };
	let override: Record<string, boolean> = {};
	if (c.env?.FLAGS) {
		try {
			const stored = await c.env.FLAGS.get('flags');
			if (stored) override = JSON.parse(stored) as Record<string, boolean>;
			Object.assign(flags, override);
		} catch {
			// A malformed value must not take the defaults down with it.
		}
	}
	// The widget needs a public site key, and the server needs the secret to check the
	// answer. Without both, the flag would ask the browser for a token nothing can
	// verify, so the pair decides. An operator can still switch it off in KV.
	const siteKey = c.env?.TURNSTILE_SITE_KEY ?? process.env.TURNSTILE_SITE_KEY ?? '';
	const secret = c.env?.TURNSTILE_SECRET ?? process.env.TURNSTILE_SECRET ?? '';
	flags['signup.turnstile'] = Boolean(siteKey && secret && (override['signup.turnstile'] ?? true));
	return json({ success: true, flags, turnstileSiteKey: siteKey }, 200, {
		'cache-control': 'public, max-age=60'
	});
});

edge.put('/flags', async (c) => {
	const token = c.req.header('authorization') ?? '';
	const secret = c.env?.FLAGS_TOKEN ?? process.env.FLAGS_TOKEN ?? '';
	if (!secret || token !== `Bearer ${secret}`)
		return json({ success: false, message: 'Forbidden' }, 403);
	if (!c.env?.FLAGS) return json({ success: false, message: 'No KV binding' }, 501);
	const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body !== 'object')
		return json({ success: false, message: 'Body must be an object' }, 400);
	const known = new Set(Object.keys(FLAG_DEFAULTS));
	const next: Record<string, boolean> = {};
	for (const [key, value] of Object.entries(body)) {
		if (!known.has(key)) return json({ success: false, message: `Unknown flag ${key}` }, 400);
		next[key] = Boolean(value);
	}
	await c.env.FLAGS.put('flags', JSON.stringify(next));
	return json({ success: true, flags: { ...FLAG_DEFAULTS, ...next } });
});

/**
 * Catalogue search, answered from the in-isolate index. The KV copy exists for
 * the queries people repeat (a title's name, the current season); it is written
 * behind the response so the first caller is not charged for the write.
 */
edge.get('/search', async (c) => {
	const q = (c.req.query('q') ?? '').trim();
	// Same ceiling as every other list on the site: a page holds twenty rows.
	const limit = Math.min(Math.max(Math.floor(Number(c.req.query('limit') ?? 12)) || 12, 1), 20);
	if (q.length < 2) return json({ success: true, q, results: [] });
	const key = `search:${q.toLowerCase()}:${limit}`;
	if (c.env?.CACHE) {
		const hit = await c.env.CACHE.get(key).catch(() => null);
		if (hit) return json({ success: true, q, cached: true, results: JSON.parse(hit) });
	}
	const results = search(q)
		.slice(0, limit)
		.map((a) => ({
			slug: a.anime_id,
			title: a.title.user_preferred || a.title.english || a.title.romaji,
			year: a.season_year ?? null,
			poster: a.cover_image?.large ?? a.cover_image?.medium ?? null
		}));
	if (c.env?.CACHE && typeof c.executionCtx?.waitUntil === 'function') {
		c.executionCtx.waitUntil(
			c.env.CACHE.put(key, JSON.stringify(results), { expirationTtl: 300 }).catch(() => {})
		);
	}
	return json({ success: true, q, results }, 200, {
		'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
	});
});

/** R2 media. Keys are restricted to the prefixes the site actually serves. */
const MEDIA_PREFIXES = ['avatars/', 'banners/', 'covers/', 'news/', 'backups/'];

edge.get('/media/*', async (c) => {
	const key = c.req.path.replace(/^\/api\/edge\/media\//, '');
	if (!MEDIA_PREFIXES.some((prefix) => key.startsWith(prefix)) || key.includes('..'))
		return json({ success: false, message: 'Not found' }, 404);
	if (!c.env?.MEDIA) return json({ success: false, message: 'No R2 binding' }, 501);
	const object = await c.env.MEDIA.get(key);
	if (!object) return json({ success: false, message: 'Not found' }, 404);
	return new Response(object.body, {
		headers: {
			'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
			'cache-control': 'public, max-age=31536000, immutable'
		}
	});
});

/**
 * Media passthrough. Range is forwarded so seeking works, and the reply keeps the
 * upstream status: a 206 with its `content-range` is what a player needs.
 */
edge.get('/stream', async (c) => {
	const target = resolveTarget(c.req.query('u') ?? null);
	if (!target.ok) return json({ success: false, message: target.reason }, 400);
	try {
		const media = await proxyMedia(target.url, {
			range: c.req.header('range') ?? null,
			method: c.req.method
		});
		return new Response(media.body, { status: media.status, headers: media.headers });
	} catch (error) {
		return json({ success: false, message: `upstream failed: ${String(error).slice(0, 80)}` }, 502);
	}
});

/** The same object, headers only: a player probes before it seeks. */
edge.on(['HEAD'], '/stream', async (c) => {
	const target = resolveTarget(c.req.query('u') ?? null);
	if (!target.ok) return json({ success: false, message: target.reason }, 400);
	try {
		const media = await proxyMedia(target.url, { method: 'HEAD' });
		return new Response(null, { status: media.status, headers: media.headers });
	} catch (error) {
		return json({ success: false, message: `upstream failed: ${String(error).slice(0, 80)}` }, 502);
	}
});

/** Manifests, with every URI pointed back through `/stream`. */
edge.get('/playlist', async (c) => {
	const target = resolveTarget(c.req.query('u') ?? null);
	if (!target.ok) return json({ success: false, message: target.reason }, 400);
	try {
		const playlist = await proxyPlaylist(target.url);
		return new Response(playlist.text, { status: playlist.status, headers: playlist.headers });
	} catch (error) {
		return json({ success: false, message: `upstream failed: ${String(error).slice(0, 80)}` }, 502);
	}
});

/** Poster and avatar passthrough for hosts that do not send CORS headers. */
edge.get('/img', async (c) => {
	const target = resolveTarget(c.req.query('u') ?? null);
	if (!target.ok) return json({ success: false, message: target.reason }, 400);
	try {
		const media = await proxyMedia(target.url);
		return new Response(media.body, {
			status: media.status,
			headers: { ...media.headers, 'cache-control': 'public, max-age=86400' }
		});
	} catch (error) {
		return json({ success: false, message: `upstream failed: ${String(error).slice(0, 80)}` }, 502);
	}
});

edge.post('/turnstile', async (c) => {
	const body = (await c.req.json().catch(() => ({}))) as { token?: string };
	const secret = c.env?.TURNSTILE_SECRET ?? process.env.TURNSTILE_SECRET ?? '';
	const verdict = await verifyTurnstile(
		String(body.token ?? ''),
		secret,
		c.req.header('cf-connecting-ip')
	);
	return json({ success: verdict.ok, reason: verdict.reason }, verdict.ok ? 200 : 400);
});

edge.notFound((c) =>
	json({ success: false, message: `No edge route for ${c.req.method} ${c.req.path}` }, 404)
);
