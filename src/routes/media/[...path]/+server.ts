/**
 * In-process HLS edge. Same contract as `workers/stream` (range, ETag, cache
 * lifetime, optional signing, synthesised master) but reading a directory, so
 * a Node/Vercel deployment can stream without a second service.
 *
 * Point `STREAM_HLS_URL` at `/media/{id}/{episode}/master.m3u8` to use it.
 */
import { readFile, stat } from 'node:fs/promises';
import type { RequestHandler } from '@sveltejs/kit';
import {
	cacheControlFor,
	contentTypeFor,
	etagMatches,
	extensionOf,
	mediaKey,
	parseRange,
	signPlaylist,
	verifySignature
} from '../../../../workers/stream/src/lib';
import { resolveMediaFile, synthesiseMaster } from '$lib/server/media';

const cors = (): Record<string, string> => ({
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
	'Access-Control-Allow-Headers': 'Range,If-None-Match',
	'Access-Control-Expose-Headers': 'Content-Length,Content-Range,Accept-Ranges,ETag',
	'Access-Control-Max-Age': '86400',
	Vary: 'Origin'
});

const text = (body: string, status: number, extra: Record<string, string> = {}) =>
	new Response(body, {
		status,
		headers: {
			...cors(),
			...extra,
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'no-store',
			'X-Content-Type-Options': 'nosniff'
		}
	});

const handler: RequestHandler = async ({ request, url, params }) => {
	const method = request.method;
	if (method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
	if (method !== 'GET' && method !== 'HEAD')
		return text('Method not allowed', 405, { Allow: 'GET, HEAD, OPTIONS' });

	const key = mediaKey(params.path ?? '');
	if (!key) return text('Not found', 404);

	const secret = process.env.STREAM_SIGNING_SECRET?.trim();
	if (secret) {
		const verdict = await verifySignature(key, url, secret);
		if (verdict === 'expired') return text('Link expired', 410);
		if (verdict !== 'ok') return text('Forbidden', 403);
	}

	const file = await resolveMediaFile(key);
	if (!file) {
		if (key.endsWith('/master.m3u8') && method === 'GET') {
			const master = await synthesiseMaster(key);
			if (master)
				return new Response(master, {
					status: 200,
					headers: {
						...cors(),
						'Content-Type': 'application/vnd.apple.mpegurl',
						'Cache-Control': 'public, max-age=30',
						'X-Content-Type-Options': 'nosniff'
					}
				});
		}
		return text('Not found', 404);
	}

	const info = await stat(file);
	const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
	const range = parseRange(request.headers.get('Range'), info.size);
	if (range === 'invalid')
		return text('Range not satisfiable', 416, {
			'Content-Range': `bytes */${info.size}`
		});

	const headers: Record<string, string> = {
		...cors(),
		'Content-Type': contentTypeFor(key),
		'Cache-Control': cacheControlFor(key),
		ETag: etag,
		'Accept-Ranges': 'bytes',
		'X-Content-Type-Options': 'nosniff',
		'X-Robots-Tag': 'noindex'
	};

	if (!range && etagMatches(request.headers.get('If-None-Match'), etag))
		return new Response(null, { status: 304, headers });

	const buffer = new Uint8Array(await readFile(file));
	const body = range ? buffer.subarray(range.start, range.end + 1) : buffer;
	if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;

	let payload: Uint8Array<ArrayBuffer> | string = body;
	if (extensionOf(key) === 'm3u8' && !range && secret) {
		const expires = Number(url.searchParams.get('e') ?? 0);
		if (Number.isFinite(expires) && expires > 0)
			payload = await signPlaylist(
				new TextDecoder().decode(body),
				key,
				expires,
				secret,
				url.origin
			);
	}

	if (method === 'HEAD')
		return new Response(null, {
			status: range ? 206 : 200,
			headers: { ...headers, 'Content-Length': String(body.byteLength) }
		});

	return new Response(payload, {
		status: range ? 206 : 200,
		headers: { ...headers, 'Content-Length': String(body.byteLength) }
	});
};

export const GET = handler;
export const HEAD = handler;
export const OPTIONS = handler;
