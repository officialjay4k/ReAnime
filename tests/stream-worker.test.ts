import { describe, it, expect } from 'vitest';
import worker from '../workers/stream/src/index';
import {
	cacheControlFor,
	contentTypeFor,
	etagMatches,
	masterFromKeys,
	mediaKey,
	normaliseKey,
	parseRange,
	renditionFromName,
	signKey,
	verifySignature
} from '../workers/stream/src/lib';
import { resolveMediaFile, synthesiseMaster } from '../src/lib/server/media';

const encoder = new TextEncoder();

interface Stored {
	bytes: Uint8Array;
	contentType?: string;
}

class FakeBucket {
	private store = new Map<string, Stored>();

	seed(key: string, body: string | Uint8Array, contentType?: string) {
		this.store.set(key, {
			bytes: typeof body === 'string' ? encoder.encode(body) : body,
			contentType
		});
	}

	private meta(key: string) {
		const entry = this.store.get(key);
		if (!entry) return null;
		return {
			key,
			size: entry.bytes.byteLength,
			httpEtag: `"${key.length}-${entry.bytes.byteLength}"`,
			httpMetadata: entry.contentType ? { contentType: entry.contentType } : undefined
		};
	}

	async head(key: string) {
		return this.meta(key);
	}

	async list({ prefix = '' }: { prefix?: string; limit?: number } = {}) {
		const objects = [...this.store.keys()]
			.filter((key) => key.startsWith(prefix))
			.map((key) => this.meta(key)!);
		return { objects };
	}

	async get(key: string, options?: { range?: { offset: number; length: number } }) {
		const meta = this.meta(key);
		if (!meta) return null;
		let bytes = this.store.get(key)!.bytes;
		if (options?.range) {
			bytes = bytes.subarray(options.range.offset, options.range.offset + options.range.length);
		}
		const copy = new Uint8Array(bytes).buffer;
		return { ...meta, body: new Response(copy).body!, range: options?.range };
	}
}

const baseEnv = () => ({ STREAMS: new FakeBucket() });

const call = (url: string, env: ReturnType<typeof baseEnv>, init?: RequestInit) =>
	worker.fetch(new Request(url, init), env as never);

describe('key normalisation', () => {
	it('accepts both prefixed and bare media paths', () => {
		expect(normaliseKey('/hls/placeholder/master.m3u8')).toBe('hls/placeholder/master.m3u8');
		expect(normaliseKey('/placeholder/720p/seg000.ts')).toBe('hls/placeholder/720p/seg000.ts');
	});

	it('maps media paths without the hls prefix', () => {
		expect(mediaKey('placeholder/master.m3u8')).toBe('placeholder/master.m3u8');
		expect(mediaKey('../etc/passwd')).toBeNull();
	});

	it('rejects traversal, empty paths and unknown extensions', () => {
		expect(normaliseKey('/hls/../../etc/passwd')).toBeNull();
		expect(normaliseKey('/hls/placeholder/%2e%2e/secret.m3u8')).toBeNull();
		expect(normaliseKey('/')).toBeNull();
		expect(normaliseKey('/hls/placeholder/readme.txt')).toBeNull();
		expect(normaliseKey('/hls/placeholder/%E0%A4%A')).toBeNull();
	});
});

describe('range parsing', () => {
	it('handles closed, open and suffix ranges', () => {
		expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
		expect(parseRange('bytes=900-', 1000)).toEqual({ start: 900, end: 999 });
		expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
	});

	it('clamps an over-long end to the object size', () => {
		expect(parseRange('bytes=0-5000', 1000)).toEqual({ start: 0, end: 999 });
	});

	it('marks unsatisfiable ranges invalid and ignores other units', () => {
		expect(parseRange('bytes=1000-', 1000)).toBe('invalid');
		expect(parseRange('bytes=5-2', 1000)).toBe('invalid');
		expect(parseRange('bytes=-0', 1000)).toBe('invalid');
		expect(parseRange('items=0-10', 1000)).toBeNull();
		expect(parseRange(null, 1000)).toBeNull();
	});
});

describe('headers and manifests', () => {
	it('maps media types and cache lifetimes', () => {
		expect(contentTypeFor('a/master.m3u8')).toBe('application/vnd.apple.mpegurl');
		expect(contentTypeFor('a/seg000.ts')).toBe('video/mp2t');
		expect(contentTypeFor('a/x.bin')).toBe('application/octet-stream');
		expect(cacheControlFor('a/seg000.ts')).toContain('immutable');
		expect(cacheControlFor('a/master.m3u8')).toContain('max-age=30');
	});

	it('compares weak and listed etags', () => {
		expect(etagMatches('"abc"', '"abc"')).toBe(true);
		expect(etagMatches('W/"abc", "def"', '"abc"')).toBe(true);
		expect(etagMatches('"nope"', '"abc"')).toBe(false);
		expect(etagMatches('*', '"abc"')).toBe(true);
	});

	it('derives a rendition from a folder name', () => {
		expect(renditionFromName('720p')).toMatchObject({ height: 720, width: 1280 });
		expect(renditionFromName('360p')?.bandwidth).toBe(800_000);
		expect(renditionFromName('hd')).toBeNull();
	});

	it('builds a master from uploaded rendition folders', () => {
		const master = masterFromKeys('hls/x/', [
			'hls/x/360p/index.m3u8',
			'hls/x/720p/index.m3u8',
			'hls/x/720p/seg000.ts'
		]);
		expect(master).toContain('RESOLUTION=1280x720');
		expect(master?.indexOf('720p/index.m3u8')).toBeLessThan(master!.indexOf('360p/index.m3u8'));
	});

	it('prefers an explicit index.json', () => {
		const master = masterFromKeys('hls/x/', ['hls/x/720p/index.m3u8'], {
			renditions: [{ name: 'hd', height: 1080, bandwidth: 6000000 }]
		});
		expect(master).toContain('RESOLUTION=1920x1080');
		expect(master).toContain('hd/index.m3u8');
	});

	it('returns null when nothing can be derived', () => {
		expect(masterFromKeys('hls/x/', ['hls/x/notes.txt'])).toBeNull();
	});
});

describe('worker delivery', () => {
	it('serves a playlist with media headers', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/x/master.m3u8', '#EXTM3U\n720p/index.m3u8\n');
		const res = await call('https://stream.test/hls/x/master.m3u8', env);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('application/vnd.apple.mpegurl');
		expect(res.headers.get('accept-ranges')).toBe('bytes');
		expect(res.headers.get('etag')).toBeTruthy();
		expect(await res.text()).toContain('#EXTM3U');
	});

	it('answers HEAD with the object size and no body', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/x/720p/seg000.ts', '0123456789');
		const res = await call('https://stream.test/hls/x/720p/seg000.ts', env, {
			method: 'HEAD'
		});
		expect(res.status).toBe(200);
		expect(res.headers.get('content-length')).toBe('10');
		expect(await res.text()).toBe('');
	});

	it('serves byte ranges for seeking', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/x/720p/seg000.ts', '0123456789');
		const res = await call('https://stream.test/hls/x/720p/seg000.ts', env, {
			headers: { Range: 'bytes=2-5' }
		});
		expect(res.status).toBe(206);
		expect(res.headers.get('content-range')).toBe('bytes 2-5/10');
		expect(res.headers.get('content-length')).toBe('4');
		expect(await res.text()).toBe('2345');
	});

	it('rejects an unsatisfiable range with 416', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/x/720p/seg000.ts', '0123456789');
		const res = await call('https://stream.test/hls/x/720p/seg000.ts', env, {
			headers: { Range: 'bytes=50-' }
		});
		expect(res.status).toBe(416);
		expect(res.headers.get('content-range')).toBe('bytes */10');
	});

	it('answers a matching If-None-Match with 304', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/x/720p/seg000.ts', '0123456789');
		const first = await call('https://stream.test/hls/x/720p/seg000.ts', env);
		const etag = first.headers.get('etag')!;
		const res = await call('https://stream.test/hls/x/720p/seg000.ts', env, {
			headers: { 'If-None-Match': etag }
		});
		expect(res.status).toBe(304);
		expect(await res.text()).toBe('');
	});

	it('handles CORS preflight and disallowed origins', async () => {
		const env = { ...baseEnv(), ALLOWED_ORIGINS: 'https://app.test' };
		const ok = await call('https://stream.test/hls/x/master.m3u8', env, {
			method: 'OPTIONS',
			headers: { Origin: 'https://app.test', 'Access-Control-Request-Headers': 'range' }
		});
		expect(ok.status).toBe(204);
		expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.test');
		expect(ok.headers.get('access-control-allow-headers')).toBe('range');

		const denied = await call('https://stream.test/hls/x/master.m3u8', env, {
			headers: { Origin: 'https://evil.test' }
		});
		expect(denied.headers.get('access-control-allow-origin')).toBeNull();
	});

	it('rejects other methods and unknown keys', async () => {
		const env = baseEnv();
		const post = await call('https://stream.test/hls/x/master.m3u8', env, { method: 'POST' });
		expect(post.status).toBe(405);
		expect(post.headers.get('allow')).toBe('GET, HEAD, OPTIONS');

		const missing = await call('https://stream.test/hls/x/nope.m3u8', env);
		expect(missing.status).toBe(404);
		const traversal = await call('https://stream.test/hls/../secret.m3u8', env);
		expect(traversal.status).toBe(404);
	});

	it('reports health with and without a bucket', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/placeholder/master.m3u8', '#EXTM3U\n');
		const res = await call('https://stream.test/health', env);
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ ok: true, bucket: 'bound', sentinel: true });

		const broken = await call('https://stream.test/health', {
			STREAMS: undefined as never
		});
		expect(broken.status).toBe(503);
	});

	it('synthesises a master when the variant folders exist', async () => {
		const env = baseEnv();
		env.STREAMS.seed('hls/y/720p/index.m3u8', '#EXTM3U\nseg000.ts\n');
		env.STREAMS.seed('hls/y/720p/seg000.ts', 'ts');
		const res = await call('https://stream.test/hls/y/master.m3u8', env);
		expect(res.status).toBe(200);
		const body = await res.text();
		expect(body).toContain('#EXTM3U');
		expect(body).toContain('720p/index.m3u8');
	});
});

describe('signed media URLs', () => {
	const secret = 'test-secret';
	const env = () => ({ ...baseEnv(), STREAM_SIGNING_SECRET: secret });

	const signed = async (path: string, expires = Math.floor(Date.now() / 1000) + 60) =>
		`https://stream.test${path}?e=${expires}&s=${await signKey(
			normaliseKey(path)!,
			expires,
			secret
		)}`;

	it('requires a valid, unexpired signature', async () => {
		const context = env();
		context.STREAMS.seed('hls/x/720p/seg000.ts', '0123456789');

		expect((await call('https://stream.test/hls/x/720p/seg000.ts', context)).status).toBe(403);
		const future = Math.floor(Date.now() / 1000) + 60;
		expect(
			(await call(`https://stream.test/hls/x/720p/seg000.ts?e=${future}&s=deadbeef`, context))
				.status
		).toBe(403);
		expect((await call(await signed('/hls/x/720p/seg000.ts'), context)).status).toBe(200);
	});

	it('distinguishes an expired link from a forged one', async () => {
		const context = env();
		context.STREAMS.seed('hls/x/720p/seg000.ts', '0123456789');
		const past = Math.floor(Date.now() / 1000) - 5;
		const res = await call(await signed('/hls/x/720p/seg000.ts', past), context);
		expect(res.status).toBe(410);
	});

	it('re-signs child URIs inside a playlist', async () => {
		const context = env();
		context.STREAMS.seed(
			'hls/x/master.m3u8',
			'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\n720p/index.m3u8\n'
		);
		const res = await call(await signed('/hls/x/master.m3u8'), context);
		const body = await res.text();
		expect(body).toMatch(/720p\/index\.m3u8\?e=\d+&s=[\w-]+/);
		expect(Number(res.headers.get('content-length'))).toBe(encoder.encode(body).byteLength);
	});

	it('verifies signatures directly', async () => {
		const expires = Math.floor(Date.now() / 1000) + 60;
		const url = new URL(await signed('/hls/x/master.m3u8', expires));
		expect(await verifySignature('hls/x/master.m3u8', url, secret)).toBe('ok');
		expect(await verifySignature('hls/x/master.m3u8', new URL('https://a/b'), secret)).toBe(
			'missing'
		);
	});
});

describe('in-process media root', () => {
	it('resolves the in-repo ladder from disk', async () => {
		const file = await resolveMediaFile('placeholder/master.m3u8');
		expect(file).toBeTruthy();
		// Normalise: Windows resolves with backslashes, POSIX with slashes.
		expect(file?.replaceAll('\\', '/')).toContain('static/streams');
	});

	it('refuses to escape the media root', async () => {
		expect(await resolveMediaFile('../../package.json')).toBeNull();
	});

	it('synthesises a master from the rendition folders on disk', async () => {
		const master = await synthesiseMaster('placeholder/master.m3u8');
		expect(master).toContain('720p/index.m3u8');
		expect(master).toContain('RESOLUTION=1280x720');
	});
});
