import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Handle, HandleServerError } from '@sveltejs/kit';
import { applyDocumentCacheHeaders, isDocument } from '$lib/server/cache-headers';
import { redirect } from '@sveltejs/kit';
import { aliasTarget } from '$lib/server/aliases';
import {
	initStore,
	recoverFromEdge,
	refreshStore,
	flush,
	setInlineWrites,
	setUrgentWrite,
	readCommittedNow,
	syncIfMoved,
	storeReady,
	restoreSession
} from '$lib/server/db';
import { storeBackend } from '$lib/server/doc-store';
import { currentUser, loadSession, TOKEN_COOKIE } from '$lib/server/store';
import { touchSession } from '$lib/server/session-store';
import { setDatabaseUrl, setSchema, beginRequest } from '$lib/server/pg';
import { setAnivexaBase, setAnivexaFetch } from '$lib/server/anivexa';
import { setEdgeCache } from '$lib/server/edge-cache';
import { setStreamSecret } from '$lib/server/stream-token';
import { compressesUpstream } from '$lib/server/runtime';
import { dev } from '$app/environment';
import { initSentry, captureError } from '$lib/server/sentry';
import { feedArticles, setInlineFeeds } from '$lib/server/news-feed';
import { edge as edgeApi } from '$lib/server/edge/app';
import { harden } from '$lib/server/security-headers';
import { sitemapRoute } from '$lib/server/sitemaps';

/** Resolve `work`, or give up after `ms` so a stalled dependency cannot hang the request. */
async function deadline<T>(work: Promise<T>, label: string, ms: number): Promise<T | undefined> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			work.catch((err) => {
				console.error(`[store] ${label} failed:`, (err as Error)?.message ?? err);
				return undefined as T | undefined;
			}),
			new Promise<T | undefined>((resolve) => {
				timer = setTimeout(() => {
					console.error(`[store] ${label} exceeded ${ms}ms`);
					resolve(undefined);
				}, ms);
			})
		]);
	} finally {
		if (timer) clearTimeout(timer);
	}
}

const COMPRESSIBLE =
	/^(?:text\/[^;]+|application\/(?:json|javascript|xml|manifest\+json)|image\/svg\+xml)/;

/**
 * Vercel compresses responses itself; a bare `node build` on a VPS does not, and
 * every document and API payload would go out at full size. Only text-shaped
 * responses are buffered, and only past the point where framing wins anything.
 */
const compress = async (request: Request, response: Response): Promise<Response> => {
	if (request.method === 'HEAD') return response;
	// The dev server frames responses itself and ignores content-encoding, which
	// leaves the browser waiting for a length it was never sent.
	if (dev) return response;
	if (compressesUpstream()) return response;
	if (response.headers.has('content-encoding')) return response;
	const type = response.headers.get('content-type') ?? '';
	if (!COMPRESSIBLE.test(type)) return response;
	const accept = request.headers.get('accept-encoding') ?? '';
	const brotli = accept.includes('br');
	if (!brotli && !accept.includes('gzip')) return response;
	const raw = Buffer.from(await response.arrayBuffer());
	if (raw.byteLength < 1024) return response;
	const body = brotli
		? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
		: gzipSync(raw, { level: 6 });
	const headers = new Headers(response.headers);
	headers.set('content-encoding', brotli ? 'br' : 'gzip');
	// Declare the framed length: a body shorter than the header promises is
	// dropped by the browser mid-response.
	headers.set('content-length', String(body.byteLength));
	const vary = headers.get('vary');
	headers.set(
		'vary',
		!vary ? 'accept-encoding' : /accept-encoding/i.test(vary) ? vary : `${vary}, accept-encoding`
	);
	return new Response(new Uint8Array(body), {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};

/**
 * Load the store once per process, pull any newer revision another instance
 * committed, and make sure our own writes are durable before the response
 * leaves, so a serverless instance can be recycled at any point.
 */
/**
 * `/api/edge/*` is answered by the Hono app before SvelteKit routing: these are
 * binding-shaped answers (KV flags, R2 media, cached search) that should not pay
 * for the page graph. Everything else falls through untouched.
 */
async function edgeRoute(event: Parameters<Handle>[0]['event']): Promise<Response | null> {
	if (!event.url.pathname.startsWith('/api/edge/')) return null;
	const env = (event.platform?.env ?? {}) as Record<string, unknown>;
	return edgeApi.fetch(event.request, env as never, event.platform?.ctx as never);
}

let feedsWarmed = false;

export const handle: Handle = async ({ event, resolve }) => {
	const handled = await edgeRoute(event);
	if (handled) return handled;
	// A Worker's socket belongs to the invocation that opened it, so the pool is
	// rotated per request and dropped with it. Sharing one across requests is what
	// made a query never settle and the write behind it fail on a deadline.
	beginRequest();
	// Old paths keep working; a redirect costs one round trip and no store access.
	if (event.request.method === 'GET' || event.request.method === 'HEAD') {
		const alias = aliasTarget(event.url.pathname, event.url.search);
		if (alias) redirect(308, alias);
	}
	// Workers reach Postgres through Hyperdrive; the pool cannot read a binding.
	const binding = (
		event.platform?.env as { HYPERDRIVE?: { connectionString?: string } } | undefined
	)?.HYPERDRIVE;
	if (binding?.connectionString) setDatabaseUrl(binding.connectionString);
	setSchema((event.platform?.env as { PG_SCHEMA?: string } | undefined)?.PG_SCHEMA);
	const env = event.platform?.env as
		| { ANIVEXA_API_URL?: string; ANIVEXA?: { fetch: typeof fetch }; STREAM_TOKEN_SECRET?: string }
		| undefined;
	setAnivexaBase(env?.ANIVEXA_API_URL);
	setAnivexaFetch(env?.ANIVEXA ? (input, init) => env.ANIVEXA!.fetch(input, init) : undefined);
	setEdgeCache(
		(event.platform as unknown as { caches?: { default?: Cache } } | undefined)?.caches?.default
	);
	setStreamSecret(env?.STREAM_TOKEN_SECRET);
	// A watch page is always followed by a resolve, and the sibling resolver pays a cold
	// start on its first call. Starting that call while the document renders keeps the
	// cold start off the player's path.
	if (event.request.method === 'GET' && event.url.pathname.startsWith('/watch/')) {
		event.platform?.ctx?.waitUntil(
			(async () => {
				const { isUp } = await import('$lib/server/anivexa');
				await isUp();
			})() as Promise<void>
		);
		// The next click is the neighbouring episode, so its provider list is asked for
		// while this one plays. A cold list is the only part of a watch page that waits
		// on another host, and it is per episode.
		const slug = decodeURIComponent(event.url.pathname.split('/')[2] ?? '');
		const asked = Number(event.url.searchParams.get('ep') ?? '');
		if (slug && Number.isFinite(asked) && asked > 0)
			event.platform?.ctx?.waitUntil(
				(async () => {
					const { warmNeighbours } = await import('$lib/server/warm');
					await warmNeighbours(slug, asked);
				})() as Promise<void>
			);
	}
	// The detail page is the step before the player, so its request resolves episode 1
	// in the background. The first viewer pays the provider scrape here, once, instead
	// of on the watch page where it would delay the video.
	if (event.request.method === 'GET' && /^\/anime\/[^/]+\/?$/.test(event.url.pathname)) {
		const slug = decodeURIComponent(event.url.pathname.split('/')[2] ?? '');
		if (slug)
			event.platform?.ctx?.waitUntil(
				(async () => {
					const { warmEpisode } = await import('$lib/server/warm');
					await warmEpisode(slug, 1);
				})() as Promise<void>
			);
	}
	if (binding?.connectionString) setInlineWrites(true);
	// Inline mode batches a read's counters into one write a second; a person's own
	// action has to land before its response answers, or the page they land on is
	// the one without their change.
	setUrgentWrite(event.request.method !== 'GET');
	if (binding?.connectionString)
		setInlineFeeds(true, (work) => event.platform?.ctx?.waitUntil(work as Promise<void>));
	initSentry();
	// A page must still render when Postgres stalls: the store keeps whatever it
	// already hydrated, and the request finishes instead of being cancelled.
	// A health probe asks one cheap question; hydrating the document for it is what
	// turned a liveness check into a five-second timeout.
	if (event.url.pathname !== '/api/v1/health') {
		// A stale read is invisible; a request blocked behind a stalled Postgres is not.
		// The document loads once per isolate, and the version poll runs in the background.
		if (!storeReady()) {
			// The colo copy first: a hit in this datacentre costs a millisecond, while
			// Postgres costs a pooler handshake. A cold isolate that finds a copy paints
			// at once and lets `initStore` finish behind the request.
			await deadline(recoverFromEdge(), 'recover', 800);
			if (!storeReady()) {
				// Nothing cached: this request has to wait for the database. Three seconds
				// is the most a person will wait for a first byte.
				await deadline(initStore(), 'initStore', 3_000);
				if (!storeReady()) await deadline(recoverFromEdge(), 'recover', 800);
			}
		}
		// A background hydrate is the first request's safety net, not a per-request
		// chore: run every time it competed with the user's own write for the pool.
		if (!storeReady()) void initStore().catch(() => {});
		// Redis answers a version probe in one small round trip, so a stale copy is worth
		// waiting out rather than answering from: a sign-in committed by another isolate
		// has to be visible to the request that follows it. The probe is one small key,
		// so every request pays it and none of them answers from a stale copy.
		if (storeReady() && storeBackend() === 'redis') {
			await deadline(refreshStore({ force: true }), 'refresh', 700);
		}
		// A signed-in request must not act on a copy another isolate already moved
		// past: a stale copy makes a delete flap, a post write resurrect rows and an
		// edit vanish until something else refreshes. Read the committed document
		// itself instead of comparing version numbers and hoping the copy is new.
		if (storeReady() && event.cookies.get(TOKEN_COOKIE)) {
			// One small version probe decides whether this isolate is behind; the document
			// is only pulled when it moved, and a conflicting write reloads on its own.
			await deadline(flush(), 'pre-read-flush', 800).catch(() => {});
			await deadline(syncIfMoved(), 'version-sync', 1_500).catch(() => {});
		}
		// A cookie is checked against the session rows, not only against this copy of
		// the document: a sign-in lands on one isolate and the next request may reach
		// another. The row is the truth; the document and Redis are only fallbacks.
		if (storeReady() && event.cookies.get(TOKEN_COOKIE)) {
			const token = event.cookies.get(TOKEN_COOKIE) ?? '';
			// Asked every time, not only when this isolate cannot answer: the copy that
			// answers is a copy of a row somebody may have deleted since, and asking
			// only on a miss is how a signed-out session keeps working.
			await deadline(loadSession(token), 'session-row', 1_500);
			if (!currentUser(event.cookies)) {
				await deadline(restoreSession(token), 'session-restore', 1_200);
				if (!currentUser(event.cookies)) await deadline(readCommittedNow(), 'auth-refresh', 2_000);
			}
			// Presence: the heartbeat the online counters read, once a minute per session.
			const beat = touchSession(token);
			if (event.platform?.ctx?.waitUntil) event.platform.ctx.waitUntil(beat);
			else void beat;
		}
		if (event.request.method === 'GET' || event.request.method === 'HEAD') {
			void refreshStore().catch(() => {});
		}
	}
	// The feed's first fetch costs seconds -- three publishers, cold DNS and TLS --
	// and whichever page arrives first should not be the one that pays for it.
	if (
		!feedsWarmed &&
		storeReady() &&
		event.request.method === 'GET' &&
		!event.url.pathname.startsWith('/api/')
	) {
		feedsWarmed = true;
		void feedArticles().catch(() => {});
	}
	// Settings is open to guests: playback and display options are per device, and
	// SettingsShell hides the account, notification, privacy, sync and security panes.
	// The interface-locale cookie is written from `app.html` instead of from here:
	// a `set-cookie` on every document stops every edge cache from storing the page,
	// and the document is the only thing that carries the marker.
	// Sitemaps: an index, the pages file and the community shards. The shard URLs
	// carry their number in the filename, which a route parameter cannot express,
	// so they are answered here and share the same response hardening.
	if (event.request.method === 'GET' || event.request.method === 'HEAD') {
		const sitemap = await sitemapRoute(event.url.pathname, event.url.origin);
		if (sitemap) {
			const sent =
				event.platform || compressesUpstream() ? sitemap : await compress(event.request, sitemap);
			return harden(sent, event.url);
		}
	}
	const response = await resolve(event);
	await deadline(flush(), 'flush', 8_000);
	// Workers drop a `content-encoding` a Worker sets while keeping the compressed
	// body, and both edges compress on the way out, so only a bare origin compresses.
	const sent =
		event.platform || compressesUpstream() ? response : await compress(event.request, response);
	// No per-request `closePool()` on the Worker: the module-scope pool is shared
	// by every request in the isolate, so the first response to finish used to
	// end sockets that concurrent requests were still awaiting — which surfaced as
	// 500s on /rating, /comments and /watchlist for any page that fans out. Idle
	// clients time out on their own and Hyperdrive pools the server side.
	// Documents must never be stored: a cached shell outlives the build that made
	// it and asks for chunks the next deploy removed. `s-maxage` here was the bug
	// — the edge held the page and Cloudflare's Browser Cache TTL rewrote it to
	// `max-age=14400` on the way out.
	if (isDocument(event.request, sent)) applyDocumentCacheHeaders(sent);
	return harden(sent, event.url);
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (status !== 404) {
		captureError(error, { path: event.url.pathname, status });
	}
	return { message };
};
