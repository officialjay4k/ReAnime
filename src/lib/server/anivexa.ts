/**
 * Streaming bridge.
 *
 * Episode streams come from the self-hosted Anivexa API
 * (https://github.com/walterwhite-69/Anivexa-API), which aggregates providers
 * and returns a direct MP4 or an HLS manifest. Some providers hand back an
 * obfuscated manifest (base64 + XOR with a per-stream key) and image-wrapped TS
 * segments, so every HLS stream is served through
 * `/api/v1/stream/manifest` and `/api/v1/stream/segment` here: decode, rewrite
 * the URIs, unwrap the segments.
 *
 * The API runs as a sidecar (`npm run anivexa`, port 4100). When it is not
 * reachable, or no provider yields a stream that actually serves bytes, the
 * caller falls back to the operator-configured or in-repo placeholder ladder.
 */

import { Buffer } from 'node:buffer';

const DEFAULT_BASE = 'http://127.0.0.1:4100';

export const PROVIDERS = process.env.STREAM_PROVIDERS?.split(',')
	.map((p) => p.trim())
	.filter(Boolean) ?? [
	'reanime',
	'anikoto',
	'animeheaven',
	'mmani',
	'animegg',
	'pahenime',
	'animesalt',
	'anipm',
	'kaa',
	'anihq',
	'animenosub',
	'anizone',
	'animedunya',
	'animeonsen'
];

export interface SubtitleTrack {
	label: string;
	lang: string;
	format: string;
	url: string;
	default: boolean;
}

export interface StreamSource {
	id: string;
	provider: string;
	server: string;
	label: string;
	type: 'hls' | 'mp4';
	language: 'sub' | 'dub';
	url: string;
	/** Upstream URL and per-stream key; server-side only. */
	origin: string;
	originKey?: string;
	/** Provider referer; some CDNs 301 without it. Server-side only. */
	referer?: string;
	subtitles: SubtitleTrack[];
}

export interface ResolvedStreams {
	provider: string;
	sources: StreamSource[];
}

export const MEDIA_HEADERS = {
	'user-agent':
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
	referer: 'https://flixcloud.cc/',
	origin: 'https://flixcloud.cc'
};

/** Provider headers, with the referer the provider expects. */
const mediaHeaders = (referer?: string): Record<string, string> => {
	if (!referer) return MEDIA_HEADERS;
	const headers: Record<string, string> = { ...MEDIA_HEADERS, referer };
	try {
		headers.origin = new URL(referer).origin;
	} catch {
		/* keep the default origin */
	}
	return headers;
};

const base = () => (process.env.ANIVEXA_API_URL?.trim() || DEFAULT_BASE).replace(/\/+$/, '');

export const encode = (value: string) => Buffer.from(value, 'utf8').toString('base64url');
export const decode = (value: string) => Buffer.from(value, 'base64url').toString('utf8');

async function getJson(url: string, timeout = 25_000): Promise<any> {
	const res = await fetch(url, {
		headers: { accept: 'application/json', 'user-agent': 'ReAnime/1.0 (+stream bridge)' },
		signal: AbortSignal.timeout(timeout)
	});
	if (!res.ok) throw new Error(`anivexa ${res.status}`);
	return res.json();
}

export async function isUp(): Promise<boolean> {
	try {
		const res = await fetch(`${base()}/`, { signal: AbortSignal.timeout(2500) });
		return res.status < 500;
	} catch {
		return false;
	}
}

/* ------------------------------------------------------------------ fetch -- */

const CACHE_TTL = 10 * 60_000;
const FAIL_TTL = 90_000;
const cache = new Map<string, { at: number; value: ResolvedStreams | null }>();

const toSource = (stream: any, provider: string, language: 'sub' | 'dub'): StreamSource | null => {
	const origin = String(stream?.url ?? '').trim();
	if (!origin) return null;
	const type = stream?.type === 'mp4' ? 'mp4' : stream?.type === 'hls' ? 'hls' : null;
	if (!type) return null;
	const server = String(stream?.server ?? provider);
	const key = stream?.playlist_key ? String(stream.playlist_key) : stream?.key ? String(stream.key) : '';
	const referer = typeof stream?.referer === 'string' ? stream.referer.trim() : '';
	const extra = `${key ? `&k=${encode(key)}` : ''}${referer ? `&r=${encode(referer)}` : ''}`;
	const subtitles: SubtitleTrack[] = (stream?.subtitles ?? [])
		.filter((s: any) => s?.url && /^(srt|vtt|ass)$/i.test(String(s.format ?? '')))
		.map((s: any) => ({
			label: String(s.language ?? 'Subtitles').replace(/\s+/g, ' ').trim(),
			lang: String(s.language ?? '').slice(0, 2).toLowerCase() || 'en',
			format: String(s.format).toLowerCase(),
			url: `/api/v1/stream/subtitle?u=${encode(String(s.url))}&f=${String(s.format).toLowerCase()}`,
			default: Boolean(s.default)
		}));
	return {
		id: `${provider}:${server}`,
		provider,
		server,
		label: server,
		type,
		language,
		url:
			type === 'hls'
				? `/api/v1/stream/manifest?u=${encode(origin)}${extra}`
				: `/api/v1/stream/media?u=${encode(origin)}${extra}`,
		origin,
		originKey: key || undefined,
		referer: referer || undefined,
		subtitles
	};
};

/** Ask one provider for an episode and keep the streams that carry a URL. */
async function fromProvider(
	provider: string,
	anilistId: string,
	ep: string,
	language: 'sub' | 'dub'
): Promise<StreamSource[]> {
	const data = await getJson(`${base()}/watch/${provider}/${anilistId}/${language}/${provider}-${ep}`);
	const rows: any[] = Array.isArray(data?.streams) ? data.streams : [];
	return rows.map((row) => toSource(row, provider, language)).filter(Boolean) as StreamSource[];
}

/** Sum the #EXTINF values of a media playlist. */
const playlistDuration = (playlist: string): number =>
	playlist
		.split(/\r?\n/)
		.filter((line) => line.startsWith('#EXTINF:'))
		.reduce((total, line) => total + (Number.parseFloat(line.slice(8)) || 0), 0);

/** Read `mvhd` from the first chunk of a progressive MP4 (0 when absent). */
const mp4Duration = (head: Buffer): number => {
	const at = head.indexOf('mvhd');
	if (at < 0 || at + 20 > head.length) return 0;
	const version = head[at + 4];
	if (version === 1) {
		const timescale = head.readUInt32BE(at + 24);
		const duration = Number(head.readBigUInt64BE(at + 28));
		return timescale ? duration / timescale : 0;
	}
	const timescale = head.readUInt32BE(at + 16);
	const duration = head.readUInt32BE(at + 20);
	return timescale ? duration / timescale : 0;
};

interface Measurement {
	ok: boolean;
	seconds: number;
}

/**
 * A stream is only worth listing if its bytes really arrive, and a full episode
 * is worth more than a trailer: several providers answer with a teaser clip or
 * with a manifest whose segments are already gone. Measure both.
 */
async function measure(source: StreamSource): Promise<Measurement> {
	try {
		if (source.type === 'mp4') {
			const res = await fetch(source.origin, {
				headers: { ...mediaHeaders(source.referer), range: 'bytes=0-1048575' },
				signal: AbortSignal.timeout(15_000)
			});
			if (!res.ok && res.status !== 206) return { ok: false, seconds: 0 };
			const head = Buffer.from(await res.arrayBuffer());
			return { ok: true, seconds: mp4Duration(head) };
		}
		let manifest = await fetchManifest(source.origin, source.originKey, source.referer);
		// The master lists variant manifests, so walk down to a media playlist.
		for (let depth = 0; depth < 3; depth++) {
			const lines = manifest.split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
			if (!lines.length) return { ok: false, seconds: 0 };
			const target = lines[0];
			const upstream = new URL(target, 'http://placeholder/').searchParams.get('u');
			if (!upstream) return { ok: false, seconds: 0 };
			const url = decode(upstream);
			if (/\.m3u8(\?|$)/i.test(url)) {
				manifest = await fetchManifest(url, source.originKey, source.referer);
				continue;
			}
			const seconds = playlistDuration(manifest);
			const res = await fetch(url, {
				headers: { ...mediaHeaders(source.referer), range: 'bytes=0-1' },
				signal: AbortSignal.timeout(15_000)
			});
			const ok =
				(res.ok || res.status === 206) && !/text\/html/i.test(res.headers.get('content-type') ?? '');
			return { ok, seconds };
		}
		return { ok: false, seconds: 0 };
	} catch {
		return { ok: false, seconds: 0 };
	}
}

const FULL_EPISODE = 120;

/**
 * Resolve a playable source list for an episode. Providers are tried in
 * parallel batches of three; the first provider that serves a full-length
 * episode wins. A provider that only has a teaser is remembered as a fallback,
 * so a chain of short clips still yields something playable.
 */
export async function resolveStreams(
	anilistId: string | number,
	ep: string | number,
	language: 'sub' | 'dub' = 'sub'
): Promise<ResolvedStreams | null> {
	const id = String(anilistId ?? '').trim();
	if (!/^\d+$/.test(id)) return null;
	const cacheKey = `${id}:${ep}:${language}`;
	const hit = cache.get(cacheKey);
	if (hit && Date.now() - hit.at < (hit.value ? CACHE_TTL : FAIL_TTL)) return hit.value;

	if (!(await isUp())) {
		cache.set(cacheKey, { at: Date.now(), value: null });
		return null;
	}

	type Candidate = { provider: string; sources: StreamSource[]; seconds: number; score: number };
	let best: Candidate | null = null;
	const queue = [...PROVIDERS];

	while (queue.length) {
		const batch = queue.splice(0, 3);
		const settled = await Promise.allSettled(
			batch.map(async (provider) => ({
				provider,
				sources: await fromProvider(provider, id, String(ep), language)
			}))
		);
		const candidates: Candidate[] = [];
		for (const result of settled) {
			if (result.status !== 'fulfilled' || !result.value.sources.length) continue;
			const { provider, sources } = result.value;
			const measured = await Promise.all(sources.slice(0, 2).map(measure));
			const seconds = measured.reduce((max, item) => (item.ok && item.seconds > max ? item.seconds : max), 0);
			if (!measured.some((item) => item.ok)) continue;
			// A full episode beats a teaser, and subtitles break ties.
			const score =
				(seconds >= FULL_EPISODE ? 1000 : 0) + (sources.some((s) => s.subtitles.length) ? 200 : 0) + seconds;
			candidates.push({ provider, sources, seconds, score });
		}
		for (const candidate of candidates) {
			if (!best || candidate.score > best.score) best = candidate;
		}
		if (best && best.seconds >= FULL_EPISODE && best.score >= 1000) {
			const value = { provider: best.provider, sources: best.sources };
			cache.set(cacheKey, { at: Date.now(), value });
			return value;
		}
	}

	const chosen = best as Candidate | null;
	if (chosen) {
		const value = { provider: chosen.provider, sources: chosen.sources };
		cache.set(cacheKey, { at: Date.now(), value });
		return value;
	}
	cache.set(cacheKey, { at: Date.now(), value: null });
	return null;
}

/* ---------------------------------------------------------------- proxying -- */

const FLIX_XOR = Uint8Array.from([
	157, 42, 241, 71, 179, 142, 92, 112, 166, 25, 228, 59, 216, 98, 15, 197
]);

/** Decode an obfuscated manifest (base64 body XOR'd with the per-stream key). */
export function decodeManifest(body: Buffer, playlistKey?: string): string {
	const text = body.toString('utf8').trim();
	if (text.startsWith('#EXTM3U')) return text;
	if (!playlistKey) throw new Error('manifest needs a key');
	const key = Buffer.from(playlistKey, 'base64');
	const payload = Buffer.from(text, 'base64');
	const out = Buffer.alloc(payload.length);
	for (let i = 0; i < payload.length; i++) out[i] = payload[i] ^ key[i % key.length];
	const decoded = out.toString('utf8').trim();
	if (!decoded.startsWith('#EXTM3U')) throw new Error('manifest decode failed');
	return decoded;
}

/** Strip the image wrapper and un-XOR a segment when the provider wraps them. */
export function unwrapSegment(body: Buffer): Buffer {
	let offset = 0;
	const isWebp =
		body.length > 12 &&
		body.subarray(0, 4).toString('latin1') === 'RIFF' &&
		body.subarray(8, 12).toString('latin1') === 'WEBP';
	const isPng =
		body.length > 8 &&
		body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	if (isWebp) offset = 12;
	else if (isPng) offset = 8;
	if (!offset) return body;
	const out = Buffer.from(body.subarray(offset));
	if (out[0] !== 0x47) for (let i = 0; i < out.length; i++) out[i] ^= FLIX_XOR[i % FLIX_XOR.length];
	return out;
}

const rewrite = (manifest: string, baseUrl: string, playlistKey?: string, referer?: string): string => {
	const keyQuery = `${playlistKey ? `&k=${encode(playlistKey)}` : ''}${referer ? `&r=${encode(referer)}` : ''}`;
	const lines = manifest.split(/\r?\n/).map((line) => {
		if (!line) return line;
		if (line.startsWith('#')) {
			if (line.startsWith('#EXT-X-KEY') || line.startsWith('#EXT-X-MAP')) {
				return line.replace(/URI="([^"]+)"/, (_match, uri: string) => {
					const absolute = new URL(uri, baseUrl).toString();
					return `URI="/api/v1/stream/key?u=${encode(absolute)}${keyQuery}"`;
				});
			}
			return line;
		}
		const absolute = new URL(line, baseUrl).toString();
		const kind = /\.m3u8(\?|$)/i.test(absolute) ? 'manifest' : 'segment';
		return `/api/v1/stream/${kind}?u=${encode(absolute)}${keyQuery}`;
	});
	return lines.join('\n');
};

export async function fetchManifest(url: string, playlistKey?: string, referer?: string): Promise<string> {
	const res = await fetch(url, {
		headers: mediaHeaders(referer),
		signal: AbortSignal.timeout(20_000)
	});
	if (!res.ok) throw new Error(`manifest ${res.status}`);
	const body = Buffer.from(await res.arrayBuffer());
	return rewrite(decodeManifest(body, playlistKey), url, playlistKey, referer);
}

export async function fetchSegment(url: string, referer?: string): Promise<{ body: Buffer; type: string }> {
	const res = await fetch(url, {
		headers: mediaHeaders(referer),
		signal: AbortSignal.timeout(20_000)
	});
	if (!res.ok) throw new Error(`segment ${res.status}`);
	const raw = Buffer.from(await res.arrayBuffer());
	const body = unwrapSegment(raw);
	return {
		body,
		type: body === raw ? res.headers.get('content-type') || 'application/octet-stream' : 'video/mp2t'
	};
}

export async function fetchKey(url: string, referer?: string): Promise<Buffer> {
	const res = await fetch(url, {
		headers: mediaHeaders(referer),
		signal: AbortSignal.timeout(15_000)
	});
	if (!res.ok) throw new Error(`key ${res.status}`);
	return Buffer.from(await res.arrayBuffer());
}

/** SRT/ASS → WebVTT so the browser can render the provider's subtitles. */
export function toVtt(text: string, format: string): string {
	if (/^WEBVTT/.test(text.trim())) return text;
	const clean = (value: string) =>
		value
			.replace(/\{\\[^}]*\}/g, '')
			.replace(/<\/?[^>]+>/g, '')
			.replace(/\r/g, '')
			.trim();
	if (format === 'ass') {
		const stamp = (value: string) => {
			const [h, m, rest] = value.split(':');
			const [s, cs] = (rest ?? '0.00').split('.');
			return `${(h ?? '0').padStart(2, '0')}:${(m ?? '0').padStart(2, '0')}:${(s ?? '0').padStart(2, '0')}.${(cs ?? '0').padEnd(2, '0').slice(0, 2)}`;
		};
		const cues: string[] = [];
		for (const line of text.split('\n')) {
			if (!line.startsWith('Dialogue:')) continue;
			const parts = line.slice(9).split(',');
			if (parts.length < 10) continue;
			const body = clean(parts.slice(9).join(','));
			if (!body) continue;
			cues.push(`${stamp(parts[1].trim())} --> ${stamp(parts[2].trim())}\n${body}`);
		}
		return `WEBVTT\n\n${cues.join('\n\n')}\n`;
	}
	const body = text
		.replace(/\r/g, '')
		.replace(/^\uFEFF/, '')
		.replace(/^(\d+)\s*$/gm, '')
		.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
	return `WEBVTT\n\n${body.trim()}\n`;
}
