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

const server = http.createServer((req, res) => {
assets(req, res, () => compress(req, res, () => handler(req, res)));
});

server.listen(port, host, () => {
console.log(`Listening on http://${host}:${port}`);
});
