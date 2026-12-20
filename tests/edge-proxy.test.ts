import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { edge } from '../src/lib/server/edge/app';
import {
	cachePolicy,
	isPrivateHost,
	proxyMedia,
	proxyPlaylist,
	resolveTarget,
	rewritePlaylist
} from '../src/lib/server/edge/stream';

/**
 * The proxy is the one route that fetches a URL a caller chooses, so the guards
 * are tested as hard as the happy path: a private address or an unlisted host
 * must be refused before any request is made, and a manifest must come back with
 * every URI pointing at us or playback dies at the first key or init segment.
 */

let upstream: Server;
let base = '';

const MANIFEST = [
	'#EXTM3U',
	'#EXT-X-VERSION:3',
	'#EXT-X-TARGETDURATION:6',
	'#EXT-X-KEY:METHOD=AES-128,URI="key.bin"',
	'#EXT-X-MAP:URI="init.mp4"',
	'#EXTINF:6.0,',
	'segment-1.m4s',
	'#EXTINF:6.0,',
	'https://cdn.example.test/segment-2.m4s',
	'#EXT-X-ENDLIST',
	''
].join('\n');

beforeAll(async () => {
	upstream = createServer((req, res) => {
		const url = new URL(req.url ?? '/', 'http://local');
		if (url.pathname.endsWith('.m3u8')) {
			res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl' });
			res.end(MANIFEST);
			return;
		}
		const body = Buffer.alloc(1024, 7);
		const range = req.headers.range;
		if (range) {
			const match = /bytes=(\d+)-(\d+)?/.exec(range);
			const start = Number(match?.[1] ?? 0);
			const end = Math.min(Number(match?.[2] ?? start + 99), 1023);
			res.writeHead(206, {
				'content-type': 'video/mp4',
				'content-range': `bytes ${start}-${end}/1024`,
				'accept-ranges': 'bytes',
				'content-length': String(end - start + 1)
			});
			res.end(body.subarray(start, end + 1));
			return;
		}
		res.writeHead(200, {
			'content-type': 'video/mp4',
			'accept-ranges': 'bytes',
			'content-length': '1024'
		});
		res.end(req.method === 'HEAD' ? undefined : body);
	});
	await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(upstream.address() as { port: number }).port}`;
});

afterAll(async () => {
	await new Promise<void>((resolve) => upstream.close(() => resolve()));
});

const call = (path: string) =>
	edge.fetch(new Request(`http://local${path}`), {} as never, { waitUntil: () => {} } as never);

describe('proxy guards', () => {
	it('refuses a private address before it is fetched', () => {
		expect(isPrivateHost('127.0.0.1')).toBe(true);
		expect(isPrivateHost('10.1.2.3')).toBe(true);
		expect(isPrivateHost('192.168.0.5')).toBe(true);
		expect(isPrivateHost('172.20.0.1')).toBe(true);
		expect(isPrivateHost('169.254.169.254')).toBe(true);
		expect(isPrivateHost('example.test')).toBe(false);
		const refused = resolveTarget('https://127.0.0.1/secret.m3u8');
		expect(refused.ok).toBe(false);
		if (!refused.ok) expect(refused.reason).toBe('private address');
	});

	it('refuses a host that is not on the list, and plain http', () => {
		const offList = resolveTarget('https://evil.example/stream.m3u8');
		expect(offList.ok).toBe(false);
		if (!offList.ok) expect(offList.reason).toContain('host not allowed');
		const plain = resolveTarget('http://test-streams.mux.dev/x.m3u8');
		expect(plain.ok).toBe(false);
		if (!plain.ok) expect(plain.reason).toBe('https only');
	});

	it('accepts a listed host, including a subdomain', () => {
		expect(resolveTarget('https://test-streams.mux.dev/playlist.m3u8').ok).toBe(true);
		expect(resolveTarget('https://cdn.storage.googleapis.com/a/b.mp4').ok).toBe(true);
	});

	it('rejects a url with credentials in it', () => {
		const res = resolveTarget('https://user:pass@test-streams.mux.dev/x.m3u8');
		expect(res.ok).toBe(false);
		if (!res.ok) expect(res.reason).toBe('credentials in url');
	});
});

describe('manifest rewriting', () => {
	it('routes segments, keys and init maps back through the proxy', () => {
		const out = rewritePlaylist(MANIFEST, 'https://test-streams.mux.dev/a/b.m3u8');
		expect(out).toContain('#EXT-X-KEY:METHOD=AES-128,URI="/api/edge/stream?u=');
		expect(out).toContain('#EXT-X-MAP:URI="/api/edge/stream?u=');
		// A relative segment resolves against the manifest, not against the site root.
		expect(out).toContain(
			`/api/edge/stream?u=${encodeURIComponent('https://test-streams.mux.dev/a/segment-1.m4s')}`
		);
		// An absolute one keeps its own host.
		expect(out).toContain(
			`/api/edge/stream?u=${encodeURIComponent('https://cdn.example.test/segment-2.m4s')}`
		);
		// Directives that are not URIs are untouched.
		expect(out).toContain('#EXT-X-TARGETDURATION:6');
		expect(out).toContain('#EXT-X-ENDLIST');
	});

	it('caches a segment forever and a manifest for seconds', () => {
		expect(cachePolicy('/a/segment-1.m4s')).toContain('immutable');
		expect(cachePolicy('/a/index.m3u8')).toContain('max-age=5');
	});
});

describe('proxy mechanics against a real upstream', () => {
	// The guard is https-only, so these mechanics tests hand proxyMedia a URL
	// directly; the guard is a separate unit, covered above.
	const local = () => new URL(`${base}/segment-1.m4s`);

	it('forwards a range and keeps the 206 and its content-range', async () => {
		const res = await proxyMedia(local(), { range: 'bytes=0-99' });
		expect(res.status).toBe(206);
		expect(res.headers['content-range']).toBe('bytes 0-99/1024');
		expect(res.headers['accept-ranges']).toBe('bytes');
		expect(res.headers['content-type']).toBe('video/mp4');
		expect(res.headers['cache-control']).toContain('immutable');
		expect(res.body).not.toBeNull();
	});

	it('returns headers and no body for HEAD', async () => {
		const res = await proxyMedia(local(), { method: 'HEAD' });
		expect(res.status).toBe(200);
		expect(res.body).toBeNull();
		expect(res.headers['content-length']).toBe('1024');
	});

	it('rewrites a manifest fetched from upstream', async () => {
		const res = await proxyPlaylist(new URL(`${base}/index.m3u8`));
		expect(res.status).toBe(200);
		expect(res.headers['content-type']).toBe('application/vnd.apple.mpegurl');
		expect(res.text).toContain('/api/edge/stream?u=');
		expect(res.text).not.toContain('\nsegment-1.m4s');
	});
});

describe('stream route guards', () => {
	it('refuses an unlisted host with 400 and a reason', async () => {
		const res = await call(
			`/api/edge/stream?u=${encodeURIComponent('https://nope.example/x.mp4')}`
		);
		expect(res.status).toBe(400);
		expect((await res.json()).message).toContain('host not allowed');
	});

	it('refuses a missing url', async () => {
		const res = await call('/api/edge/stream');
		expect(res.status).toBe(400);
		expect((await res.json()).message).toBe('missing url');
	});

	it('refuses an unlisted image host too', async () => {
		const res = await call(`/api/edge/img?u=${encodeURIComponent('https://nope.example/a.jpg')}`);
		expect(res.status).toBe(400);
	});

	it('refuses a playlist from an unlisted host', async () => {
		const res = await call(
			`/api/edge/playlist?u=${encodeURIComponent('https://nope.example/a.m3u8')}`
		);
		expect(res.status).toBe(400);
	});
});

describe('search limits and cache', () => {
	it('caps a search page at twenty rows and keeps the cache header', async () => {
		const res = await call('/api/edge/search?q=one&limit=500');
		expect(res.status).toBe(200);
		expect(res.headers.get('cache-control')).toContain('stale-while-revalidate');
		const body = await res.json();
		expect(Array.isArray(body.results)).toBe(true);
		expect(body.results.length).toBeLessThanOrEqual(20);
	});
});

/**
 * A master playlist lists other playlists. Relayed through the stream route they
 * arrive verbatim, and their segment URIs are relative, so a player resolves them
 * against our origin and 404s. They have to recurse through the playlist route.
 */
describe('nested manifests', () => {
	const master = [
		'#EXTM3U',
		'#EXT-X-STREAM-INF:BANDWIDTH=1280000',
		'720/index.m3u8',
		'#EXT-X-STREAM-INF:BANDWIDTH=256000',
		'240/index.m3u8',
		''
	].join('\n');

	it('sends a variant playlist back through the playlist route', () => {
		const out = rewritePlaylist(master, 'https://cdn.example/hls/master.m3u8');
		expect(out.match(/\/api\/edge\/playlist\?u=/g)?.length).toBe(2);
		expect(out).not.toContain('/api/edge/stream?u=');
	});

	it('sends segments to the stream route', () => {
		const media = ['#EXTM3U', '#EXTINF:6.0,', 'seg-1.ts', '#EXTINF:6.0,', 'seg-2.ts', ''].join(
			'\n'
		);
		const out = rewritePlaylist(media, 'https://cdn.example/hls/720/index.m3u8');
		expect(out.match(/\/api\/edge\/stream\?u=/g)?.length).toBe(2);
		expect(out).not.toContain('/api/edge/playlist?u=');
	});

	it('keeps keys and init maps on the stream route', () => {
		const media = [
			'#EXTM3U',
			'#EXT-X-MAP:URI="init.mp4"',
			'#EXT-X-KEY:METHOD=AES-128,URI="k.key"',
			'#EXTINF:6.0,',
			'seg.ts',
			''
		].join('\n');
		const out = rewritePlaylist(media, 'https://cdn.example/hls/720/index.m3u8');
		expect(out.match(/\/api\/edge\/stream\?u=/g)?.length).toBe(3);
	});

	it('resolves a variant against the master, not the origin', () => {
		const out = rewritePlaylist(master, 'https://cdn.example/hls/master.m3u8');
		expect(out).toContain(encodeURIComponent('https://cdn.example/hls/720/index.m3u8'));
	});

	it('leaves a query-bearing manifest on the playlist route', () => {
		const out = rewritePlaylist('720/index.m3u8?token=abc', 'https://cdn.example/hls/master.m3u8');
		expect(out).toContain('/api/edge/playlist?u=');
	});
});
