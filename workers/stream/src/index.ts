/**
 * HLS edge for the watch page.
 *
 * Objects live in R2 under `hls/<title>/<episode>/…`; the worker only reads
 * them. It adds what a browser player needs: CORS for the app origin, byte
 * ranges for seeking, conditional requests, long cache life for segments and a
 * short one for playlists.
 *
 * Two things it does beyond static delivery:
 *
 * - A missing `<episode>/master.m3u8` is synthesised from the renditions that
 *   were uploaded, so publishing an episode is just "drop the variant folders".
 * - When `STREAM_SIGNING_SECRET` is set, every media URL must carry an HMAC
 *   signature and playlist URIs are re-signed as they are served.
 */

import {
	cacheControlFor,
	contentTypeFor,
	etagMatches,
	extensionOf,
	masterFromKeys,
	normaliseKey,
	parseRange,
	signPlaylist,
	verifySignature
} from './lib';

interface R2HttpMetadata {
	contentType?: string;
	contentLanguage?: string;
	cacheControl?: string;
}

interface R2Object {
	key: string;
	size: number;
	httpEtag: string;
	httpMetadata?: R2HttpMetadata;
}

interface R2ObjectBody extends R2Object {
	body: ReadableStream;
	range?: { offset: number; length: number };
}

interface R2Bucket {
	get(
		key: string,
		options?: { range?: { offset: number; length: number } }
	): Promise<R2ObjectBody | null>;
	head(key: string): Promise<R2Object | null>;
	list(options?: { prefix?: string; limit?: number }): Promise<{ objects: R2Object[] }>;
}

export interface Env {
	STREAMS: R2Bucket;
	/** Comma-separated origins allowed to read the ladder. Unset means `*`. */
	ALLOWED_ORIGINS?: string;
	/** Enables signed media URLs when present. */
	STREAM_SIGNING_SECRET?: string;
}

type HeaderMap = Record<string, string>;

const HEALTH_SENTINEL = 'hls/placeholder/master.m3u8';

function corsHeaders(request: Request, env: Env): HeaderMap {
	const origin = request.headers.get('Origin') ?? '';
	const configured = (env.ALLOWED_ORIGINS ?? '')
		.split(',')
		.map((value) => value.trim())
		.filter(Boolean);
	const allowAll = configured.length === 0 || configured.includes('*');
	const headers: HeaderMap = {
		'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
		'Access-Control-Allow-Headers': 'Range,If-None-Match,Content-Type',
		'Access-Control-Expose-Headers': 'Content-Length,Content-Range,Accept-Ranges,ETag',
		'Access-Control-Max-Age': '86400',
		Vary: 'Origin'
	};
	if (allowAll) headers['Access-Control-Allow-Origin'] = '*';
	else if (origin && configured.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
	return headers;
}

function textResponse(
	body: string,
	status: number,
	headers: HeaderMap,
	extra: HeaderMap = {}
): Response {
	return new Response(body, {
		status,
		headers: {
			...headers,
			...extra,
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'no-store',
			'X-Content-Type-Options': 'nosniff'
		}
	});
}

function mediaHeaders(
	key: string,
	object: R2Object,
	headers: HeaderMap,
	range: { start: number; end: number } | null
): Headers {
	const out = new Headers(headers);
	out.set('Content-Type', object.httpMetadata?.contentType ?? contentTypeFor(key));
	out.set('Cache-Control', object.httpMetadata?.cacheControl ?? cacheControlFor(key));
	out.set('ETag', object.httpEtag);
	out.set('Accept-Ranges', 'bytes');
	out.set('X-Content-Type-Options', 'nosniff');
	out.set('X-Robots-Tag', 'noindex');
	if (object.httpMetadata?.contentLanguage)
		out.set('Content-Language', object.httpMetadata.contentLanguage);
	if (range) {
		out.set('Content-Range', `bytes ${range.start}-${range.end}/${object.size}`);
		out.set('Content-Length', String(range.end - range.start + 1));
	} else {
		out.set('Content-Length', String(object.size));
	}
	return out;
}

async function synthesiseMaster(
	key: string,
	env: Env,
	headers: HeaderMap
): Promise<Response | null> {
	const prefix = key.slice(0, key.length - 'master.m3u8'.length);
	const listed = await env.STREAMS.list({ prefix, limit: 1000 });
	const keys = listed.objects.map((object) => object.key);
	let index: unknown = null;
	const indexKey = `${prefix}index.json`;
	if (keys.includes(indexKey)) {
		const object = await env.STREAMS.get(indexKey);
		if (object) {
			try {
				index = JSON.parse(await new Response(object.body).text());
			} catch {
				index = null;
			}
		}
	}
	const master = masterFromKeys(prefix, keys, index);
	if (!master) return null;
	return new Response(master, {
		status: 200,
		headers: {
			...headers,
			'Content-Type': 'application/vnd.apple.mpegurl',
			'Cache-Control': 'public, max-age=30, stale-while-revalidate=30',
			'X-Content-Type-Options': 'nosniff',
			'X-Robots-Tag': 'noindex'
		}
	});
}

async function servePlaylist(
	key: string,
	object: R2ObjectBody,
	url: URL,
	env: Env,
	headers: HeaderMap
): Promise<Response> {
	const body = await new Response(object.body).text();
	const secret = env.STREAM_SIGNING_SECRET?.trim();
	const expires = Number(url.searchParams.get('e') ?? 0);
	const payload =
		secret && Number.isFinite(expires) && expires > 0
			? await signPlaylist(body, key, expires, secret, url.origin)
			: body;
	const out = mediaHeaders(key, object, headers, null);
	// Signing rewrites URIs, so the object size is no longer the body size.
	out.set('Content-Length', String(new TextEncoder().encode(payload).byteLength));
	return new Response(payload, { status: 200, headers: out });
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const headers = corsHeaders(request, env);
		const method = request.method;

		if (method === 'OPTIONS')
			return new Response(null, {
				status: 204,
				headers: {
					...headers,
					'Access-Control-Allow-Headers':
						request.headers.get('Access-Control-Request-Headers') ??
						'Range,If-None-Match,Content-Type'
				}
			});

		if (method !== 'GET' && method !== 'HEAD')
			return textResponse('Method not allowed', 405, headers, {
				Allow: 'GET, HEAD, OPTIONS'
			});

		if (url.pathname === '/health' || url.pathname === '/healthz') {
			let sentinel = false;
			if (env.STREAMS) {
				try {
					sentinel = Boolean(await env.STREAMS.head(HEALTH_SENTINEL));
				} catch {
					sentinel = false;
				}
			}
			return Response.json(
				{
					ok: Boolean(env.STREAMS),
					service: 'reanime-stream',
					bucket: env.STREAMS ? 'bound' : 'missing',
					signed: Boolean(env.STREAM_SIGNING_SECRET),
					sentinel
				},
				{
					status: env.STREAMS ? 200 : 503,
					headers: { ...headers, 'Cache-Control': 'no-store' }
				}
			);
		}

		if (!env.STREAMS) return textResponse('Stream bucket is not bound', 503, headers);

		const key = normaliseKey(url.pathname);
		if (!key) return textResponse('Not found', 404, headers);

		const secret = env.STREAM_SIGNING_SECRET?.trim();
		if (secret) {
			const verdict = await verifySignature(key, url, secret);
			if (verdict === 'expired') return textResponse('Link expired', 410, headers);
			if (verdict !== 'ok') return textResponse('Forbidden', 403, headers);
		}

		const object = await env.STREAMS.head(key);
		if (!object) {
			if (key.endsWith('/master.m3u8') && method === 'GET') {
				const synthesised = await synthesiseMaster(key, env, headers);
				if (synthesised) return synthesised;
			}
			return textResponse('Not found', 404, headers);
		}

		const range = parseRange(request.headers.get('Range'), object.size);
		if (range === 'invalid')
			return textResponse('Range not satisfiable', 416, headers, {
				'Content-Range': `bytes */${object.size}`
			});

		if (!range && etagMatches(request.headers.get('If-None-Match'), object.httpEtag)) {
			const out = new Headers(headers);
			out.set('ETag', object.httpEtag);
			out.set('Cache-Control', cacheControlFor(key));
			return new Response(null, { status: 304, headers: out });
		}

		if (extensionOf(key) === 'm3u8' && !range && method === 'GET') {
			const body = await env.STREAMS.get(key);
			if (!body) return textResponse('Not found', 404, headers);
			return servePlaylist(key, body, url, env, headers);
		}

		if (method === 'HEAD') {
			return new Response(null, {
				status: range ? 206 : 200,
				headers: mediaHeaders(key, object, headers, range)
			});
		}

		const body = await env.STREAMS.get(
			key,
			range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined
		);
		if (!body) return textResponse('Not found', 404, headers);

		return new Response(body.body, {
			status: range ? 206 : 200,
			headers: mediaHeaders(key, object, headers, range)
		});
	}
};
