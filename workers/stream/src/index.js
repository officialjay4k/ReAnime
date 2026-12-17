/**
 * HLS edge for the watch page.
 *
 * Objects live in R2 under `hls/<rendition>/…`; the worker only reads them. It
 * adds the headers a browser player needs and nothing else: CORS for the app
 * origin, byte ranges for seeking, long cache life for segments, a short one
 * for playlists so a re-upload is picked up quickly.
 */

const TYPES = {
	m3u8: 'application/vnd.apple.mpegurl',
	ts: 'video/mp2t',
	m4s: 'video/iso.segment',
	mp4: 'video/mp4',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	vtt: 'text/vtt'
};

const ext = (key) => key.slice(key.lastIndexOf('.') + 1).toLowerCase();

function corsHeaders(request, env) {
	const origin = request.headers.get('Origin') ?? '';
	const allowed = (env.ALLOWED_ORIGINS ?? '')
		.split(',')
		.map((value) => value.trim())
		.filter(Boolean);
	const allow =
		allowed.includes('*') || allowed.includes(origin) ? origin || '*' : (allowed[0] ?? '');
	return {
		'Access-Control-Allow-Origin': allow,
		'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
		'Access-Control-Allow-Headers': 'Range,If-None-Match,Content-Type',
		'Access-Control-Expose-Headers': 'Content-Length,Content-Range,Accept-Ranges,ETag',
		'Access-Control-Max-Age': '86400',
		Vary: 'Origin'
	};
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const cors = corsHeaders(request, env);

		if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
		if (request.method !== 'GET' && request.method !== 'HEAD')
			return new Response('Method not allowed', { status: 405, headers: cors });

		if (url.pathname === '/health')
			return Response.json(
				{ ok: true, bucket: env.STREAMS ? 'bound' : 'missing' },
				{ headers: cors }
			);

		const key = `hls${url.pathname.replace(/^\/hls/, '')}`.replace(/\/+/g, '/');
		if (!/\.(m3u8|ts|m4s|mp4|jpg|jpeg|png|vtt)$/i.test(key))
			return new Response('Not found', { status: 404, headers: cors });

		const range = request.headers.get('Range');
		const object = await env.STREAMS.get(key, range ? { range: request.headers } : {});
		if (!object) return new Response('Not found', { status: 404, headers: cors });

		const headers = new Headers(cors);
		headers.set('Content-Type', TYPES[ext(key)] ?? 'application/octet-stream');
		headers.set('Accept-Ranges', 'bytes');
		headers.set('ETag', object.httpEtag);
		headers.set(
			'Cache-Control',
			ext(key) === 'm3u8' ? 'public, max-age=60' : 'public, max-age=31536000, immutable'
		);
		if (range && object.range) {
			const start = object.range.offset ?? 0;
			const length = object.range.length ?? object.size - start;
			headers.set('Content-Range', `bytes ${start}-${start + length - 1}/${object.size}`);
		}
		if (object.httpMetadata?.contentLanguage)
			headers.set('Content-Language', object.httpMetadata.contentLanguage);

		if (request.method === 'HEAD') {
			headers.set('Content-Length', String(object.size));
			return new Response(null, { status: 200, headers });
		}
		const status = range && object.range ? 206 : 200;
		return new Response(object.body, { status, headers });
	}
};
