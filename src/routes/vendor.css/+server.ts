import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import css from '$lib/vendor/bundle.css?raw';
import type { RequestHandler } from './$types';

const RAW = new TextEncoder().encode(css);
// ~880 kB of upstream rules, the one stylesheet every page blocks on. Brotli q11
// lands around a third smaller than gzip, so it is worth precomputing once.
const GZIP = gzipSync(RAW, { level: 9 });
const BROTLI = brotliCompressSync(RAW, {
	params: {
		[constants.BROTLI_PARAM_QUALITY]: 11,
		[constants.BROTLI_PARAM_SIZE_HINT]: RAW.byteLength
	}
});

const headers = new Headers({
	'content-type': 'text/css; charset=utf-8',
	'cache-control': 'public, max-age=31536000, immutable',
	vary: 'accept-encoding'
});

export const GET: RequestHandler = ({ request }) => {
	const accept = request.headers.get('accept-encoding') ?? '';
	if (accept.includes('br')) {
		return new Response(new Uint8Array(BROTLI), {
			headers: new Headers([...headers, ['content-encoding', 'br']])
		});
	}
	if (accept.includes('gzip')) {
		return new Response(new Uint8Array(GZIP), {
			headers: new Headers([...headers, ['content-encoding', 'gzip']])
		});
	}
	return new Response(RAW, { headers });
};
