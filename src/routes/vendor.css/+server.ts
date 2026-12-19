import css from '$lib/vendor/bundle.css?raw';
import type { RequestHandler } from './$types';

// The edge compresses text/css itself and adds the matching header. Compressing
// here produced gzip bytes whose `content-encoding` the runtime dropped, so the
// browser parsed gzip as CSS and the page rendered unstyled.
const RAW = new TextEncoder().encode(css);

const headers = new Headers({
'content-type': 'text/css; charset=utf-8',
'cache-control': 'public, max-age=31536000, immutable'
});

export const GET: RequestHandler = () => new Response(RAW, { headers });
