import { gzipSync } from 'node:zlib';
import css from '$lib/vendor/bundle.css?raw';
import type { RequestHandler } from './$types';

const RAW = new TextEncoder().encode(css);
const GZIP = gzipSync(RAW, { level: 9 });

const headers = new Headers({
'content-type': 'text/css; charset=utf-8',
'cache-control': 'public, max-age=31536000, immutable',
vary: 'accept-encoding'
});

export const GET: RequestHandler = ({ request }) => {
if (request.headers.get('accept-encoding')?.includes('gzip')) {
return new Response(new Uint8Array(GZIP), {
headers: new Headers([...headers, ['content-encoding', 'gzip']])
});
}
return new Response(RAW, { headers });
};
