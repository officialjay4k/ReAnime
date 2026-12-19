import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Handle, HandleServerError } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { initStore, refreshStore, flush } from '$lib/server/db';
import { usePlatform } from '$lib/server/pg';
import { cacheKind, readEdge, writeEdge } from '$lib/server/edge-cache';
import { compressesUpstream } from '$lib/server/runtime';
import { dev } from '$app/environment';
import { initSentry, captureError } from '$lib/server/sentry';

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
	const timing = process.env.RA_TIMING ? Date.now() : 0;
	const mark = (label: string) => {
		if (!timing) return;
		console.log(`[timing] ${label} ${Date.now() - timing}ms ${event.url.pathname}`);
	};
	const request = event.request;
	const anonymous = !request.headers.get('cookie') && !request.headers.get('authorization');
	const kind = anonymous && request.method === 'GET' ? cacheKind(event.url.pathname) : null;
	const skipCache = /no-cache|no-store/i.test(request.headers.get('cache-control') ?? '');

	// Before the store is touched: a hit here costs no invocation work at all.
	if (kind && !skipCache) {
		const hit = await readEdge(request, kind);
		if (hit) {
			mark('edge-hit');
			return hit;
		}
	}

	initSentry();
	// Bindings live on `platform`; the database layer needs Hyperdrive before any query.
	usePlatform(event.platform);
	await initStore();
	mark('initStore');
	await refreshStore();
	mark('refreshStore');
	// Settings is open to guests: playback and display options are per device, and
	// SettingsShell hides the account, notification, privacy, sync and security panes.
	// The interface-locale cookie is written from `app.html` instead of from here:
	// a `set-cookie` on every document stops every edge cache from storing the page,
	// and the document is the only thing that carries the marker.
	const isDocument =
		request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html');
	const response = await resolve(event);
	mark('resolve');
	await flush();
	mark('flush');
	const sent = await compress(request, response);
	// A visitor with no cookies gets the same document as the next one, so let the
	// CDN hold it briefly. Anything personal already carries a session cookie.
	if (isDocument && sent.status === 200 && anonymous && !sent.headers.has('cache-control')) {
		sent.headers.set('cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
	}
	if (kind && !skipCache && !sent.headers.has('set-cookie')) {
		const store = writeEdge(request, kind, sent);
		const ctx = (
			event.platform as { ctx?: { waitUntil?: (p: Promise<unknown>) => void } } | undefined
		)?.ctx;
		if (ctx?.waitUntil) ctx.waitUntil(store);
		else await store;
	}
	return sent;
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (status !== 404) {
		captureError(error, { path: event.url.pathname, status });
	}
	return { message };
};
