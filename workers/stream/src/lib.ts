/**
 * Pure helpers for the HLS edge. No Cloudflare bindings are touched here so the
 * module can be unit-tested in plain Node.
 */

export const CONTENT_TYPES: Record<string, string> = {
	m3u8: 'application/vnd.apple.mpegurl',
	ts: 'video/mp2t',
	m4s: 'video/iso.segment',
	mp4: 'video/mp4',
	m4a: 'audio/mp4',
	aac: 'audio/aac',
	webm: 'video/webm',
	vtt: 'text/vtt',
	srt: 'application/x-subrip',
	key: 'application/octet-stream',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	json: 'application/json'
};

/** Extensions the edge will serve. Anything else is a 404, not a bucket probe. */
const ALLOWED = new Set(Object.keys(CONTENT_TYPES));

export function extensionOf(key: string): string {
	const dot = key.lastIndexOf('.');
	return dot < 0 ? '' : key.slice(dot + 1).toLowerCase();
}

export function contentTypeFor(key: string): string {
	return CONTENT_TYPES[extensionOf(key)] ?? 'application/octet-stream';
}

/**
 * Segments never change once published, so they can be cached for a year.
 * Playlists and JSON indexes can be re-published, so they stay short-lived.
 */
export function cacheControlFor(key: string): string {
	const ext = extensionOf(key);
	if (ext === 'm3u8') return 'public, max-age=30, stale-while-revalidate=30';
	if (ext === 'json') return 'public, max-age=30';
	if (ext === 'vtt' || ext === 'srt') return 'public, max-age=3600';
	if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp')
		return 'public, max-age=86400';
	return 'public, max-age=31536000, immutable';
}

/**
 * Map a request path onto an R2 key. Everything lives under `hls/`, so both
 * `/hls/<path>` (the documented shape) and `/<path>` (worker mounted at the
 * zone root) resolve to the same object.
 *
 * Returns `null` for anything that is not a safe, allow-listed media path.
 */
export function mediaKey(pathname: string): string | null {
	let path: string;
	try {
		path = decodeURIComponent(pathname);
	} catch {
		return null;
	}
	if (path.includes('\0') || path.includes('\\')) return null;
	const segments = path.split('/').filter(Boolean);
	if (!segments.length) return null;
	if (segments.some((segment) => segment === '.' || segment === '..')) return null;
	const key = segments.join('/');
	if (!ALLOWED.has(extensionOf(key))) return null;
	return key;
}

export function normaliseKey(pathname: string): string | null {
	const key = mediaKey(pathname);
	if (!key) return null;
	return key.startsWith('hls/') ? key : `hls/${key}`;
}

export interface ByteRange {
	start: number;
	end: number;
}

/**
 * Parse a single `Range` header. Returns `null` when the header is absent or
 * not a byte range we handle, and `'invalid'` when it is unsatisfiable (416).
 */
export function parseRange(header: string | null, size: number): ByteRange | 'invalid' | null {
	if (!header) return null;
	const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
	if (!match) return null;
	const [, rawStart, rawEnd] = match;
	if (!rawStart && !rawEnd) return 'invalid';
	if (size <= 0) return 'invalid';

	if (!rawStart) {
		const suffix = Number(rawEnd);
		if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
		return { start: Math.max(0, size - suffix), end: size - 1 };
	}

	const start = Number(rawStart);
	if (!Number.isFinite(start) || start >= size) return 'invalid';
	const end = rawEnd ? Number(rawEnd) : size - 1;
	if (!Number.isFinite(end) || end < start) return 'invalid';
	return { start, end: Math.min(end, size - 1) };
}

/** Weak comparison against a comma-separated `If-None-Match` list. */
export function etagMatches(header: string | null, etag: string): boolean {
	if (!header) return false;
	const normalise = (value: string) => value.trim().replace(/^W\//, '');
	const wanted = normalise(etag);
	return header
		.split(',')
		.map(normalise)
		.some((candidate) => candidate === '*' || candidate === wanted);
}

export interface Rendition {
	name: string;
	bandwidth: number;
	width: number;
	height: number;
	codecs?: string;
}

const even = (value: number) => (value % 2 === 0 ? value : value + 1);

/** Bandwidth heuristics used when a rendition has no explicit `index.json` entry. */
function defaultBandwidth(height: number): number {
	const table: Record<number, number> = {
		240: 400_000,
		360: 800_000,
		480: 1_400_000,
		540: 1_800_000,
		720: 2_800_000,
		1080: 5_000_000,
		1440: 9_000_000,
		2160: 16_000_000
	};
	return table[height] ?? Math.max(300_000, height * 3000);
}

/** `720p` → 1280x720. Returns `null` for names that carry no resolution. */
export function renditionFromName(name: string): Rendition | null {
	const match = /^(\d{3,4})p$/i.exec(name);
	if (!match) return null;
	const height = Number(match[1]);
	if (!Number.isFinite(height) || height <= 0) return null;
	return {
		name,
		bandwidth: defaultBandwidth(height),
		width: even(Math.round((height * 16) / 9)),
		height
	};
}

export function renderMaster(renditions: Rendition[]): string {
	const lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS'];
	for (const rendition of renditions) {
		const codecs = rendition.codecs ?? 'avc1.4d401f,mp4a.40.2';
		lines.push(
			`#EXT-X-STREAM-INF:BANDWIDTH=${rendition.bandwidth},AVERAGE-BANDWIDTH=${rendition.bandwidth},RESOLUTION=${rendition.width}x${rendition.height},CODECS="${codecs}"`,
			`${rendition.name}/index.m3u8`
		);
	}
	return `${lines.join('\n')}\n`;
}

/**
 * Build a master playlist for `<prefix>/master.m3u8` when no such object was
 * uploaded. An operator can either drop an `index.json` describing the ladder
 * or just upload `<rendition>/index.m3u8` directories.
 */
export function masterFromKeys(prefix: string, keys: string[], indexJson?: unknown): string | null {
	const declared = parseRenditionIndex(indexJson);
	if (declared.length) return renderMaster(declared);

	const names = new Set<string>();
	for (const key of keys) {
		if (!key.startsWith(prefix)) continue;
		const rest = key.slice(prefix.length);
		const match = /^([^/]+)\/index\.m3u8$/.exec(rest);
		if (match) names.add(match[1]);
	}
	const renditions = [...names]
		.map(renditionFromName)
		.filter((value): value is Rendition => value !== null)
		.sort((a, b) => b.height - a.height);
	return renditions.length ? renderMaster(renditions) : null;
}

export function parseRenditionIndex(value: unknown): Rendition[] {
	if (!value || typeof value !== 'object') return [];
	const rows = (value as { renditions?: unknown }).renditions;
	if (!Array.isArray(rows)) return [];
	const out: Rendition[] = [];
	for (const row of rows) {
		if (!row || typeof row !== 'object') continue;
		const entry = row as Record<string, unknown>;
		const name = typeof entry.name === 'string' ? entry.name : '';
		const height = Number(entry.height);
		if (!/^[a-z0-9._-]+$/i.test(name) || !Number.isFinite(height) || height <= 0) continue;
		const width = Number(entry.width);
		out.push({
			name,
			height,
			width: Number.isFinite(width) && width > 0 ? width : even(Math.round((height * 16) / 9)),
			bandwidth:
				Number.isFinite(Number(entry.bandwidth)) && Number(entry.bandwidth) > 0
					? Number(entry.bandwidth)
					: defaultBandwidth(height),
			codecs: typeof entry.codecs === 'string' ? entry.codecs : undefined
		});
	}
	return out.sort((a, b) => b.height - a.height);
}

/* --------------------------------------------------------------- signing -- */

const encoder = new TextEncoder();

function base64url(bytes: ArrayBuffer): string {
	let binary = '';
	for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signKey(key: string, expires: number, secret: string): Promise<string> {
	const cryptoKey = await crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signature = await crypto.subtle.sign(
		'HMAC',
		cryptoKey,
		encoder.encode(`${key}\n${expires}`)
	);
	return base64url(signature);
}

export type SignatureVerdict = 'ok' | 'missing' | 'expired' | 'invalid';

/**
 * Optional access control. When `STREAM_SIGNING_SECRET` is set every media
 * request must carry `?e=<unix expiry>&s=<hmac>`. The app signs URLs server-side
 * so the bucket is never readable by a bare origin.
 */
export async function verifySignature(
	key: string,
	url: URL,
	secret: string,
	now = Date.now()
): Promise<SignatureVerdict> {
	const rawExpiry = url.searchParams.get('e');
	const signature = url.searchParams.get('s');
	if (!rawExpiry || !signature) return 'missing';
	const expires = Number(rawExpiry);
	if (!Number.isFinite(expires) || expires <= 0) return 'invalid';
	if (expires * 1000 < now) return 'expired';
	const expected = await signKey(key, expires, secret);
	if (expected.length !== signature.length) return 'invalid';
	let diff = 0;
	for (let i = 0; i < expected.length; i++)
		diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
	return diff === 0 ? 'ok' : 'invalid';
}

export function withSignature(url: string, expires: number, signature: string): string {
	const separator = url.includes('?') ? '&' : '?';
	return `${url}${separator}e=${expires}&s=${signature}`;
}

/**
 * A signed master playlist has to hand the signature down to its variants and
 * to `#EXT-X-KEY` / `#EXT-X-MAP` URIs, otherwise the player's follow-up requests
 * are unsigned and rejected.
 */
export async function signPlaylist(
	body: string,
	key: string,
	expires: number,
	secret: string,
	origin: string
): Promise<string> {
	const base = new URL(key, origin);
	const signUri = async (uri: string) => {
		if (/^[a-z]+:\/\//i.test(uri)) return uri;
		const resolved = new URL(uri, base);
		const childKey = normaliseKey(resolved.pathname);
		if (!childKey) return uri;
		return withSignature(uri, expires, await signKey(childKey, expires, secret));
	};

	const out: string[] = [];
	for (const line of body.split('\n')) {
		if (!line.startsWith('#') && line.trim()) {
			out.push(await signUri(line.trim()));
			continue;
		}
		if (line.startsWith('#EXT-X-KEY') || line.startsWith('#EXT-X-MAP')) {
			const match = /URI="([^"]+)"/.exec(line);
			if (match) out.push(line.replace(match[1], await signUri(match[1])));
			else out.push(line);
			continue;
		}
		out.push(line);
	}
	return out.join('\n');
}
