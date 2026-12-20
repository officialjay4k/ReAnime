import css from '$lib/vendor/bundle.css?raw';
import type { RequestHandler } from './$types';

// The edge compresses text/css itself and adds the matching header. Compressing
// here produced gzip bytes whose `content-encoding` the runtime dropped, so the
// browser parsed gzip as CSS and the page rendered unstyled.
const RAW = new TextEncoder().encode(css);

const ETAG = `"vendor-${RAW.length}"`;

const headers = new Headers({
'content-type': 'text/css; charset=utf-8',
etag: ETAG,
'cache-control': 'no-cache, must-revalidate'
});

export const GET: RequestHandler = ({ request }) =>
	request.headers.get('if-none-match') === ETAG
		? new Response(null, { status: 304, headers })
		: new Response(RAW, { headers });
