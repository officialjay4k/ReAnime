import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Handle, HandleServerError } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { initStore, refreshStore, flush, setInlineWrites } from '$lib/server/db';
import { closePool, setDatabaseUrl, setSchema } from '$lib/server/pg';
import { setAnivexaBase, setAnivexaFetch } from '$lib/server/anivexa';
import { setStreamSecret } from '$lib/server/stream-token';
import { initSentry, captureError } from '$lib/server/sentry';
import { feedArticles, setInlineFeeds } from '$lib/server/news-feed';
import { currentUser, episodesFor, search } from '$lib/server/store';
import { searchCatalog } from '$lib/server/search-catalog';
import { detailFor, detailIds } from '$lib/server/anime-detail';

let warmed = false;

const COMPRESSIBLE =
	/^(?:text\/[^;]+|application\/(?:json|javascript|xml|manifest\+json)|image\/svg\+xml)/;

/**
 * Vercel compresses responses itself; a bare `node build` on a VPS does not, and
 * every document and API payload would go out at full size. Only text-shaped
 * responses are buffered, and only past the point where framing wins anything.
 */
const compress = async (request: Request, response: Response): Promise<Response> => {
	if (process.env.VERCEL || request.method === 'HEAD') return response;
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
	headers.delete('content-length');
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
	const binding = (event.platform?.env as { HYPERDRIVE?: { connectionString?: string } } | undefined)
		?.HYPERDRIVE;
	if (binding?.connectionString) setDatabaseUrl(binding.connectionString);
	setSchema((event.platform?.env as { PG_SCHEMA?: string } | undefined)?.PG_SCHEMA);
	const env = event.platform?.env as { ANIVEXA_API_URL?: string; ANIVEXA?: { fetch: typeof fetch }; STREAM_TOKEN_SECRET?: string } | undefined;
	setAnivexaBase(env?.ANIVEXA_API_URL);
	setAnivexaFetch(env?.ANIVEXA ? (input, init) => env.ANIVEXA!.fetch(input, init) : undefined);
	setStreamSecret(env?.STREAM_TOKEN_SECRET);
	if (binding?.connectionString) setInlineWrites(true);
	if (binding?.connectionString) setInlineFeeds(true, (work) => event.platform?.ctx?.waitUntil(work as Promise<void>));
	initSentry();
	await initStore();
	await refreshStore();
	if (!warmed) {
		warmed = true;
		// The newsroom feeds take seconds to answer; warm them off the request path.
		// Background work must be declared to a Worker, otherwise its leftover I/O is
		// attributed to whichever request comes next and cancels that one.
		const bg = (work: Promise<unknown>) => {
			const done = work.catch(() => {});
			const ctx = event.platform?.ctx;
			if (ctx) ctx.waitUntil(done);
			else void done;
		};
		bg(feedArticles());
		// The catalogue indexes build lazily and a cold build costs seconds, which the
		// first visitor would otherwise pay on /watch or /anime.
		const first = searchCatalog().anime[0];
		if (first) {
			search('a');
			episodesFor(first);
			const [id] = detailIds();
			if (id) bg(Promise.resolve(detailFor(id)));
		}
	}
	// Settings is open to guests: playback and display options are per device, and
	// SettingsShell hides the account, notification, privacy, sync and security panes.
	// The site marks the interface locale in a cookie; match the name it uses.
	// Only documents get the cookie: setting it on stylesheets and chunks would make
	// every static response uncacheable by shared caches.
	const isDocument =
		event.request.method === 'GET' &&
		(event.request.headers.get('accept') ?? '').includes('text/html');
	if (isDocument && !event.cookies.get('APP_LOCALE')) {
		event.cookies.set('APP_LOCALE', 'en', {
			path: '/',
			maxAge: 60 * 60 * 24 * 365,
			sameSite: 'lax',
			httpOnly: false
		});
	}
	const response = await resolve(event);
	await flush();
	// The Workers runtime drops a `content-encoding` header set by the Worker while
	// keeping the compressed body, so compressing here breaks the response; the edge
	// compresses Workers traffic itself.
	const final = event.platform ? response : await compress(event.request, response);
	if (event.platform?.ctx) await closePool();
	return final;
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (status !== 404) {
		captureError(error, { path: event.url.pathname, status });
	}
	return { message };
};
