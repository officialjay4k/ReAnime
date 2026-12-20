/**
 * The stream and image proxy.
 *
 * A player cannot fetch a publisher's segments directly: the manifests carry
 * relative URIs, the hosts do not send CORS headers, and seeking needs Range
 * passthrough. Proxying fixes all three, and it is the one thing that belongs at
 * the edge rather than behind SvelteKit's page graph.
 *
 * A proxy that will fetch any URL is an SSRF hole, so the host list is explicit
 * and private address space is refused before the request is made. Nothing here
 * forwards cookies or authorization: the proxy has no session of its own.
 */

/** Hosts the proxy will fetch from. Override with STREAM_ALLOWED_HOSTS (comma separated). */
const DEFAULT_HOSTS = [
	'test-streams.mux.dev',
	'demo.unified-streaming.com',
	'bitdash-a.akamaihd.net',
	'storage.googleapis.com',
	'cdn.jsdelivr.net'
];

export function allowedHosts(): string[] {
	const extra = (process.env.STREAM_ALLOWED_HOSTS ?? '')
		.split(',')
		.map((h) => h.trim().toLowerCase())
		.filter(Boolean);
	return [...DEFAULT_HOSTS, ...extra];
}

/** 127.0.0.1, 10.x, 192.168.x, 172.16-31.x, 169.254.x, ::1 and friends. */
export function isPrivateHost(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
	if (host === 'localhost' || host === '::1' || host.endsWith('.localhost')) return true;
	const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
	if (v4) {
		const [a, b] = [Number(v4[1]), Number(v4[2])];
		if (a === 10 || a === 127 || a === 0) return true;
		if (a === 169 && b === 254) return true;
		if (a === 192 && b === 168) return true;
		if (a === 172 && b >= 16 && b <= 31) return true;
	}
	return host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80');
}

export type TargetCheck = { ok: true; url: URL } | { ok: false; reason: string };

/**
 * Resolves a caller-supplied URL to something safe to fetch. Only https, only a
 * listed host, never an address inside a network we might be running on.
 */
export function resolveTarget(raw: string | null, hosts = allowedHosts()): TargetCheck {
	if (!raw) return { ok: false, reason: 'missing url' };
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return { ok: false, reason: 'not a url' };
	}
	if (url.protocol !== 'https:') return { ok: false, reason: 'https only' };
	if (url.username || url.password) return { ok: false, reason: 'credentials in url' };
	if (isPrivateHost(url.hostname)) return { ok: false, reason: 'private address' };
	const host = url.host.toLowerCase();
	if (!hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`)))
		return { ok: false, reason: `host not allowed: ${url.host}` };
	return { ok: true, url };
}

const PLAYLIST = /\.m3u8($|\?)/i;
const SEGMENT = /\.(ts|m4s|mp4|m4a|aac|vtt|webvtt|key)($|\?)/i;

/** A URI whose path is a manifest, so it must be rewritten rather than relayed. */
const NESTED_MANIFEST = /\.m3u8?$/i;

/** A playlist is rewritten every few seconds; a segment never changes. */
export function cachePolicy(path: string): string {
	if (PLAYLIST.test(path)) return 'public, max-age=5, s-maxage=10';
	if (SEGMENT.test(path)) return 'public, max-age=31536000, immutable';
	return 'public, max-age=300';
}

/**
 * Points every URI in a manifest back through this proxy.
 *
 * Both the bare URI lines and the `URI="…"` attributes (keys, init segments,
 * media renditions) have to move, or playback fails the moment it needs an
 * encryption key or an fMP4 init.
 */
/**
 * Points every URI in a manifest back through this proxy.
 *
 * Both the bare URI lines and the `URI="…"` attributes (keys, init segments,
 * media renditions) have to move, or playback fails the moment it needs an
 * encryption key or an fMP4 init.
 *
 * A nested manifest goes back through the playlist route, not the stream route:
 * proxied as a stream it arrives verbatim and its segment URIs are relative, so a
 * player resolves them against this origin and 404s one level down. Only binary
 * objects — segments, keys, init maps — go to the stream route.
 */
export function rewritePlaylist(
	text: string,
	base: string,
	proxyPath = '/api/edge/stream',
	playlistPath = '/api/edge/playlist'
): string {
	const toProxy = (raw: string) => {
		if (!raw || raw.startsWith('data:') || raw.startsWith('#')) return raw;
		let absolute: URL;
		try {
			absolute = new URL(raw, base);
		} catch {
			return raw;
		}
		const path = NESTED_MANIFEST.test(absolute.pathname) ? playlistPath : proxyPath;
		return `${path}?u=${encodeURIComponent(absolute.toString())}`;
	};
	return text
		.split('\n')
		.map((line) => {
			const trimmed = line.trim();
			if (!trimmed) return line;
			if (trimmed.startsWith('#')) {
				return trimmed.replace(/URI="([^"]+)"/g, (_m, uri: string) => `URI="${toProxy(uri)}"`);
			}
			return toProxy(trimmed);
		})
		.join('\n');
}

export interface ProxyOptions {
	/** Range header from the caller, passed through so seeking works. */
	range?: string | null;
	/** HEAD gets headers without a body. */
	method?: string;
	fetchImpl?: typeof fetch;
}

export interface ProxyResult {
	status: number;
	headers: Record<string, string>;
	body: ReadableStream<Uint8Array> | null;
}

/**
 * Fetches one object and shapes the reply for a media client. `accept-ranges`
 * and a 206 are passed through untouched: recomputing them here would break
 * seeking in ways that only show up mid-episode.
 */
export async function proxyMedia(target: URL, options: ProxyOptions = {}): Promise<ProxyResult> {
	const fetchImpl = options.fetchImpl ?? fetch;
	const method = options.method === 'HEAD' ? 'HEAD' : 'GET';
	const upstream = await fetchImpl(target.toString(), {
		method,
		headers: {
			...(options.range ? { range: options.range } : {}),
			accept: '*/*',
			// Identify ourselves rather than pretending to be a browser.
			'user-agent': 'ReAnimeEdgeProxy/1.0'
		},
		redirect: 'follow'
	});
	const headers: Record<string, string> = {
		'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream',
		'cache-control': cachePolicy(target.pathname),
		'access-control-allow-origin': '*',
		'x-proxy-source': target.host
	};
	for (const name of ['content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
		const value = upstream.headers.get(name);
		if (value) headers[name] = value;
	}
	return {
		status: upstream.status,
		headers,
		body: method === 'HEAD' ? null : (upstream.body as ReadableStream<Uint8Array> | null)
	};
}

export interface PlaylistResult {
	status: number;
	headers: Record<string, string>;
	text: string;
}

/** Fetches a manifest and rewrites it, so a player can follow it through us. */
export async function proxyPlaylist(
	target: URL,
	options: { fetchImpl?: typeof fetch } = {}
): Promise<PlaylistResult> {
	const fetchImpl = options.fetchImpl ?? fetch;
	const upstream = await fetchImpl(target.toString(), {
		headers: { accept: '*/*', 'user-agent': 'ReAnimeEdgeProxy/1.0' }
	});
	const text = await upstream.text();
	if (!upstream.ok) {
		return {
			status: upstream.status,
			headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' },
			text
		};
	}
	return {
		status: 200,
		headers: {
			'content-type': 'application/vnd.apple.mpegurl',
			'cache-control': cachePolicy(target.pathname),
			'access-control-allow-origin': '*'
		},
		text: rewritePlaylist(text, target.toString())
	};
}
