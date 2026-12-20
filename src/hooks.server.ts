import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Handle, HandleServerError } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { initStore, refreshStore, flush, setInlineWrites, storeReady } from '$lib/server/db';
import { setSupabase, setSchema, closePool } from '$lib/server/pg';
import { setAnivexaBase, setAnivexaFetch } from '$lib/server/anivexa';
import { setEdgeCache } from '$lib/server/edge-cache';
import { setStreamSecret } from '$lib/server/stream-token';
import { compressesUpstream } from '$lib/server/runtime';
import { dev } from '$app/environment';
import { initSentry, captureError } from '$lib/server/sentry';
import { setInlineFeeds } from '$lib/server/news-feed';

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
export const handle: Handle = async ({ event, resolve }) => {
	// Workers reach Postgres through Hyperdrive; the pool cannot read a binding.
	const binding = (
		event.platform?.env as { HYPERDRIVE?: { connectionString?: string } } | undefined
	)?.HYPERDRIVE;
	// Hyperdrive hangs for minutes opening its origin connection to the pooler, while a
	// direct connection answers in milliseconds, so an explicit URL wins when present.
	const direct = (event.platform?.env as { DATABASE_URL?: string } | undefined)?.DATABASE_URL;
	// The store talks to PostgREST over HTTPS: a Worker TCP socket dies with the
	// request that opened it, and the pooler closed long-lived ones mid-write.
	const store = event.platform?.env as
		| { SUPABASE_URL?: string; SUPABASE_SERVICE_KEY?: string; SUPABASE_TABLE?: string }
		| undefined;
	setSupabase(store?.SUPABASE_URL, store?.SUPABASE_SERVICE_KEY);
	setSchema(store?.SUPABASE_TABLE);
	const env = event.platform?.env as
		| { ANIVEXA_API_URL?: string; ANIVEXA?: { fetch: typeof fetch }; STREAM_TOKEN_SECRET?: string }
		| undefined;
	setAnivexaBase(env?.ANIVEXA_API_URL);
	setAnivexaFetch(env?.ANIVEXA ? (input, init) => env.ANIVEXA!.fetch(input, init) : undefined);
	setEdgeCache(
		(event.platform as unknown as { caches?: { default?: Cache } } | undefined)?.caches?.default
	);
	setStreamSecret(env?.STREAM_TOKEN_SECRET);
	if (binding?.connectionString) setInlineWrites(true);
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
		if (!storeReady()) await deadline(initStore(), 'initStore', 20_000);
		// A signed-in visitor is about to read rows they just wrote, and the colo copy
		// can be minutes old, so its version is checked before the handler runs. The
		// origin pooler queues a connection under load, so this budget has to survive a
		// slow handshake; the check itself is one cheap version query.
		const writes = event.request.method !== 'GET' && event.request.method !== 'HEAD';
		const auth = event.url.pathname.startsWith('/api/v1/auth/');
		// A sign-in or write reads rows another isolate committed moments ago; the
		// colo copy it started from can be minutes old and rejects a fresh password.
		if (writes || auth || (event.request.headers.get('cookie') ?? '').includes('project_r_token=')) {
			await deadline(refreshStore(), 'refresh', 15_000);
		} else {
			void refreshStore().catch(() => {});
		}
	}
	// Settings is open to guests: playback and display options are per device, and
	// SettingsShell hides the account, notification, privacy, sync and security panes.
	// The interface-locale cookie is written from `app.html` instead of from here:
	// a `set-cookie` on every document stops every edge cache from storing the page,
	// and the document is the only thing that carries the marker.
	const isDocument =
		event.request.method === 'GET' &&
		(event.request.headers.get('accept') ?? '').includes('text/html');
	const response = await resolve(event);
	await deadline(flush(), 'flush', 25_000);
	// A Worker socket belongs to the request that opened it, so a pooled client that
	// outlives its request is a dead socket for the next one — the write that used it
	// died as 'Connection terminated unexpectedly'. Close before answering.
	if (event.platform) await closePool().catch(() => {});
	// Workers drop a `content-encoding` a Worker sets while keeping the compressed
	// body, and both edges compress on the way out, so only a bare origin compresses.
	const sent =
		event.platform || compressesUpstream() ? response : await compress(event.request, response);
	// No per-request `closePool()` on the Worker: the module-scope pool is shared
	// by every request in the isolate, so the first response to finish used to
	// end sockets that concurrent requests were still awaiting — which surfaced as
	// 500s on /rating, /comments and /watchlist for any page that fans out. Idle
	// clients time out on their own and Hyperdrive pools the server side.
	// A visitor with no cookies gets the same document as the next one, so let the
	// CDN hold it briefly. Anything personal already carries a session cookie.
	if (
		isDocument &&
		sent.status === 200 &&
		!event.request.headers.get('cookie') &&
		!sent.headers.has('cache-control')
	) {
		sent.headers.set('cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
	}
	return sent;
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (status !== 404) {
		captureError(error, { path: event.url.pathname, status });
	}
	return { message };
};
