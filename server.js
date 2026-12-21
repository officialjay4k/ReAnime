/**
 * Node entrypoint for the adapter-node build.
 *
 * `build/index.js` serves everything through SvelteKit, which compresses nothing:
 * a 470 kB document goes out as 470 kB. Cloudflare does the compression in
 * production, but the local and audit servers have to be representative or every
 * measurement taken against them is a measurement of the missing gzip. Static
 * assets come from `staticAsset` below, everything else goes to SvelteKit through
 * `compression`.
 */
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { join } from 'node:path';
import compression from 'compression';
import { lookup } from 'mrmime';
import { handler } from './build/handler.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

const ASSET_ROOT = 'build/client';

/**
 * Static assets, served by hand rather than by sirv.
 *
 * sirv caches the `stat` of every path it has answered and streams the file when a
 * later request names it again. Rebuild under a running server and that cached
 * answer points at a file the new build has replaced: the stream emits ENOENT, the
 * `uncaughtException` filter below swallows it, and the response is left open with
 * no headers and no body. A browser holds six connections per host, so six such
 * requests freeze every later navigation — the axe run stalling on its second
 * route was exactly this.
 *
 * Statting per request makes a vanished file a plain miss that falls through to
 * SvelteKit, and a read that fails mid-flight ends the response instead of
 * leaving it hanging.
 */
const staticAsset = (req, res, next) => {
	if (req.method !== 'GET' && req.method !== 'HEAD') return next();
	const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
	if (url.includes('..') || url === '/') return next();
	const path = join(ASSET_ROOT, url);
	let stat;
	try {
		stat = statSync(path);
	} catch {
		return next();
	}
	if (!stat.isFile()) return next();
	const immutable = url.startsWith('/_app/immutable/');
	res.setHeader('content-type', lookup(path) || 'application/octet-stream');
	// No `content-length`: this response is written under `compress` below, and a
	// length declared before framing stops the middleware from framing at all.
	res.setHeader('etag', `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`);
	res.setHeader(
		'cache-control',
		immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
	);
	if (req.method === 'HEAD') return res.end();
	const stream = createReadStream(path);
	stream.on('error', () => {
		if (!res.headersSent) {
			res.writeHead(404, { 'content-type': 'text/plain' });
			res.end('Not found');
		} else res.destroy();
	});
	stream.pipe(res);
};
const compress = compression({ threshold: 1024 });

/**
 * A read that loses its file mid-flight must not take the process with it: an
 * unhandled stream error is an `uncaughtException`, and Node exits, every request
 * in flight included. This happened once while pruning a stale `.br` by hand and
 * cost a running server. `staticAsset` handles the common case itself; this stays
 * for the paths it cannot see.
 */
process.on('uncaughtException', (err) => {
	if (
		err &&
		(err.code === 'ENOENT' || err.code === 'EPIPE' || err.code === 'ERR_HTTP_HEADERS_SENT')
	) {
		console.error(`[static] ${err.code} ${err.path ?? ''}`);
		return;
	}
	throw err;
});

const server = http.createServer((req, res) => {
	const fail = (err) => {
		console.error(`[server] ${req.method} ${req.url}`, err?.message ?? err);
		// A handler that has already started writing cannot be given a 500; the
		// connection is closed instead of pretending the body is an error page.
		if (res.headersSent) return res.end();
		res.writeHead(500, { 'content-type': 'text/plain' });
		res.end('Internal error');
	};
	res.on('error', fail);
	req.on('error', fail);
	try {
		// Compression wraps the asset branch, not the other way round: an asset
		// piped straight to the socket never reaches a middleware that runs after it.
		compress(req, res, (err2) => {
			if (err2) return fail(err2);
			staticAsset(req, res, (err) => {
				if (err) return fail(err);
				const pending = handler(req, res);
				if (pending && typeof pending.catch === 'function') pending.catch(fail);
			});
		});
	} catch (err) {
		fail(err);
	}
});

server.listen(port, host, () => {
	console.log(`Listening on http://${host}:${port}`);
});
