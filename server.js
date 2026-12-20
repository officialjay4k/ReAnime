/**
 * Node entrypoint for the adapter-node build.
 *
 * `build/index.js` serves everything through SvelteKit, which compresses nothing:
 * a 470 kB document goes out as 470 kB. Cloudflare does the compression in
 * production, but the local and audit servers have to be representative or every
 * measurement taken against them is a measurement of the missing gzip. Static
 * assets are handed to sirv (pre-compressed variants when the build made them),
 * everything else to SvelteKit through `compression`.
 */
import http from 'node:http';
import compression from 'compression';
import sirv from 'sirv';
import { handler } from './build/handler.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

const assets = sirv('build/client', {
	etag: true,
	maxAge: 31536000,
	immutable: true,
	gzip: true,
	brotli: true
});
const compress = compression({ threshold: 1024 });

/**
 * A missing asset must not take the process with it. sirv picks the compressed
 * sibling by name and streams it; if that file disappears between the lookup and
 * the read (a deploy, a cache sweep), the stream emits ENOENT and, with nothing
 * listening, Node exits — every request in flight included. This happened once
 * while pruning a stale `.br` by hand and cost a running server.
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
		assets(req, res, (err) => {
			if (err) return fail(err);
			compress(req, res, (err2) => {
				if (err2) return fail(err2);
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
