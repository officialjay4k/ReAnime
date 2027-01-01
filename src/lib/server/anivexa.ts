/**
 * Episode resolver.
 *
 * Streams come from the Anivexa API (https://github.com/walterwhite-69/Anivexa-API),
 * a self-hosted aggregator that maps an AniList id to provider episodes. Point
 * `ANIVEXA_API_URL` at a running instance (`node server.js`, port 4000 by
 * default) or at your own deployment.
 *
 * Two things make this more than a passthrough:
 *
 * - A provider can answer with a teaser, a dead manifest or an obfuscated
 *   playlist, so every candidate is measured before it is offered: the bytes
 *   have to arrive and the playlist has to be a full episode.
 * - FlixCloud-style sources return the master playlist as base64 XOR'd with a
 *   per-stream key and wrap segments in PNG/WebP headers, so playback goes
 *   through the signed relay in `/api/v1/stream/*`, which decodes both.
 */

import { getEdgeCache } from '$lib/server/edge-cache';
import { Buffer } from 'node:buffer';
import { b64, signQuery } from '$lib/server/stream-token';
import { reanimeRows } from './reanime';
import { resolveInProcess } from './v1/race';
import { v1WatchAll, V1_PROVIDERS } from './v1/edge';
import { v1Flix, type FlixServer } from './v1/flix';
import { catalog } from '$lib/server/store';

const DEFAULT_BASE = 'https://anivexa-api-v8f4.onrender.com';

/** Providers, most reliable first; `STREAM_PROVIDERS` overrides the list. */
export const PROVIDERS_ALL: string[] = [
	...new Set(
		process.env.STREAM_PROVIDERS?.split(',')
			.map((p) => p.trim())
			.filter(Boolean) ?? [
			'reanime',
			'kaa',
			'anihq',
			'anikoto',
			'pahenime',
			'animegg',
			'anipm',
			'animeheaven',
			'animenosub',
			'anizone',
			'animesalt',
			'mmani',
			'animedunya',
			'animeonsen'
		]
	)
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
	type: 'hls' | 'mp4' | 'embed';
	language: 'sub' | 'dub';
	url: string;
	/** A provider's own player page, which plays with the provider's headers, not ours. */
	embed?: { label: string; url: string };
	origin: string;
	originKey?: string;
	referer?: string;
	subtitles: SubtitleTrack[];
	/** WebVTT sprite sheet for the seek preview. */
	thumbnails?: string;
	intro?: { start: number; end: number; title?: string };
	outro?: { start: number; end: number; title?: string };
	chapters?: { start: number; end: number; title: string }[];
}

export interface ProviderNote {
	provider: string;
	verified: boolean;
	note?: string;
}

export type ResolveResult =
	| {
			ok: true;
			provider: string;
			sources: StreamSource[];
			providers?: ProviderNote[];
			cache?: 'memory' | 'edge';
	  }
	| { ok: false; reason: string; providers?: ProviderNote[]; cache?: 'memory' | 'edge' };

// Workers expose bindings per request, so the deployment passes the origin in
// instead of relying on process.env being populated at module scope.
let baseOverride: string | null = null;

export const setAnivexaBase = (url?: string): void => {
	baseOverride = url?.trim() || null;
};

// A Worker cannot subrequest another Worker's workers.dev hostname (Cloudflare
// answers 1042 "same zone"), so the deployment hands in a service binding.
type UpstreamFetch = (input: string, init?: RequestInit) => Promise<Response>;

let upstreamFetch: UpstreamFetch | null = null;

export const setAnivexaFetch = (fn?: UpstreamFetch): void => {
	upstreamFetch = fn ?? null;
};

const call = async (url: string, init?: RequestInit): Promise<Response> => {
	if (!upstreamFetch) return fetch(url, init);
	// The service binding skips the public edge, but a binding hiccup must never cost a
	// provider its streams: retry over the public URL before giving up on the request.
	try {
		const res = await upstreamFetch(url, init);
		if (res.status < 500) return res;
	} catch {
		/* fall through to the public URL */
	}
	return fetch(url, init);
};

const base = (): string =>
	(baseOverride || process.env.ANIVEXA_API_URL?.trim() || DEFAULT_BASE).replace(/\/+$/, '');

const BUDGET_MS = Number(process.env.STREAM_RESOLVE_BUDGET_MS ?? 11_000);
// A cold title, and every dub track, is scraped slower than a warm sub: at 2.5 s the
// first dub resolve for a title regularly came back with no server at all.
const PROVIDER_TIMEOUT_MS = Number(process.env.STREAM_PROVIDER_TIMEOUT_MS ?? 4_500);
// Providers asked per resolve. Every `/watch` call is a scrape on the API host, so the
// shortlist is what keeps one page view from costing fourteen of them.
const PROVIDER_LIMIT = Math.max(1, Number(process.env.STREAM_PROVIDER_LIMIT ?? 3));
// The menu is a background call, so it may ask every provider the availability probe names
// instead of the three the first frame can afford. Every one of them is a scrape, hence a
// ceiling: the sweep that found the winner has already proved the resolver is up.
const MENU_PROVIDER_LIMIT = Math.max(
	PROVIDER_LIMIT,
	Number(process.env.STREAM_MENU_PROVIDERS ?? 9)
);
// Nothing waits on the menu, so a provider that needs nine seconds to scrape still earns a
// button; the first frame is long gone by then.
const MENU_PROVIDER_TIMEOUT_MS = Number(process.env.STREAM_MENU_PROVIDER_TIMEOUT_MS ?? 16_000);
// Scrapes in flight at once for the menu. The host queues them, so a wider fan-out is slower.
const MENU_CONCURRENCY = Math.max(1, Number(process.env.STREAM_MENU_CONCURRENCY ?? 5));
// The menu stops as soon as it has this many providers: one per host is the whole point of the
// round-robin ladder, so waiting for the rest buys nothing. The soft stop is the compromise for
// a title only three hosts carry, and the hard budget is the ceiling for a title nobody has.
// anikoto needs about eleven seconds and is the fourth host that actually plays; a target of
// four ends the sweep while it is still scraping and leaves the menu two hosts wide.
const MENU_TARGET_PROVIDERS = Math.max(1, Number(process.env.STREAM_MENU_TARGET ?? 5));
const MENU_SOFT_MIN = Math.max(1, Number(process.env.STREAM_MENU_SOFT_MIN ?? 3));
const MENU_SOFT_BUDGET_MS = Number(process.env.STREAM_MENU_SOFT_BUDGET_MS ?? 12_000);
// Providers that answer with streams but sit behind the shortlist in `PROVIDERS`. The menu
// asks them before the ones that hang, because a slot spent on a provider that never answers
// is a button the viewer does not get.
const MENU_PREFERENCE = (
	process.env.STREAM_MENU_PREFERENCE ??
	'reanime,mmani,animeheaven,anizone,animenosub,anikoto,anihq,anipm,animegg,pahenime,kaa,animesalt,animedunya,animeonsen'
)
	.split(',')
	.map((p) => p.trim())
	.filter(Boolean);
// Buttons in the menu. One per provider first, so this is really "how many hosts".
const MENU_SOURCES = Math.max(4, Number(process.env.STREAM_MENU_SOURCES ?? 6));
/**
 * Asked first, in this order, because the order is a promise about latency: mmani answers
 * in about a second, anihq in four to six, anikoto in eight to eleven. The first playable
 * answer ends the resolve, so the list is sorted by how fast a provider answers, not by how
 * complete its catalogue is. `STREAM_SHORTLIST` overrides the order.
 */
const SHORTLIST_ALL = (() => {
	const raw = process.env.STREAM_SHORTLIST?.split(',')
		.map((p) => p.trim())
		.filter(Boolean);
	return raw?.length ? raw : ['mmani', 'anihq', 'anikoto'];
})();
export const PROVIDERS = PROVIDERS_ALL;
const SHORTLIST = SHORTLIST_ALL;
/**
 * Asked only when every shortlist provider came back empty. animegg carries almost
 * everything, but a cold scrape of it measured 57 s, so it must never hold the first play.
 */
const LAST_RESORT = (process.env.STREAM_LAST_RESORT ?? 'animegg')
	.split(',')
	.map((p) => p.trim())
	.filter(Boolean);
// A title's episode list changes at most once a week, so a ten-minute memory of "who has
// episode N" costs nothing and saves the probe on every resolve after the first.
const AVAILABILITY_TTL = 10 * 60_000;
// The probe is an optimisation, never a gate: past this it is abandoned and the usual
// provider order stands, so a slow catalogue never delays the first stream.
const AVAILABILITY_BUDGET_MS = Number(process.env.STREAM_AVAILABILITY_MS ?? 1_500);
const availableFor = new Map<string, { at: number; has: Set<string> }>();

/**
 * True when a `/episodes` payload lists `ep` for `provider` in `language`. A provider that
 * errored carries `{ error, stack }` and lists nothing, which reads the same as a title it
 * does not carry.
 */
export function catalogueHasEpisode(
	data: unknown,
	provider: string,
	language: 'sub' | 'dub',
	ep: string
): boolean {
	const rows = (data as Record<string, { episodes?: Record<string, unknown> }> | null)?.[provider]
		?.episodes?.[language];
	return (
		Array.isArray(rows) && rows.some((row: { number?: number }) => String(row?.number ?? '') === ep)
	);
}

/**
 * One `/episodes/<a>/<b>/<c>/<id>` call answers "who actually has this episode", which is
 * the difference between three provider scrapes and fourteen. A probe that fails or names
 * nobody is not evidence of absence: the caller keeps its usual order.
 */
async function availability(
	id: string,
	ep: string,
	language: 'sub' | 'dub',
	providers: string[]
): Promise<Set<string> | null> {
	const key = `${id}:${ep}:${language}`;
	const hit = availableFor.get(key);
	if (hit && Date.now() - hit.at < AVAILABILITY_TTL) return hit.has;
	const probe = (async () => {
		const data = await getJson(
			`${base()}/episodes/${providers.join('/')}/${id}`,
			AVAILABILITY_BUDGET_MS * 2
		);
		const has = new Set<string>();
		for (const provider of providers)
			if (catalogueHasEpisode(data, provider, language, ep)) has.add(provider);
		return has;
	})();
	const has = await Promise.race([
		probe.catch(() => null),
		new Promise<null>((resolve) => setTimeout(() => resolve(null), AVAILABILITY_BUDGET_MS))
	]);
	if (has) availableFor.set(key, { at: Date.now(), has });
	return has;
}
// Provider links are signed and stop resolving within minutes, so a long cache is
// a cache of 404s. The client re-resolves when playback dies; this keeps the
// window small enough that it rarely has to.
// A resolved menu is worth keeping: the hosts that carry a title answer the same URLs for
// hours, and a signed link that ages out answers 403, which evicts this entry (see
// `evictStreams`) so the next viewer pays for a fresh scrape instead of a dead button.
const CACHE_TTL = Number(process.env.STREAM_CACHE_TTL_MS ?? 30 * 60_000);
// Probing a CDN from the Worker's egress is a bonus, never a gate: a slow probe
// must not delay a source the resolver already returned.
const PROBE_BUDGET_MS = Number(process.env.STREAM_PROBE_BUDGET_MS ?? 300);
// Enough distinct providers to fill the menu is the goal: the reference player offers
// one button per provider, not one CDN twice.
// Once one provider can play, the menu's other buttons are worth only a short wait: a
// sibling that answered in the same instant keeps its button, one that did not is
// cancelled.
const FIRST_SUCCESS_GRACE_MS = Number(process.env.STREAM_FIRST_GRACE_MS ?? 400);
// A fill has no viewer waiting on it, so the providers that lost the race are given the
// time they need to add their buttons to the menu.
const MENU_BUDGET_MS = Number(process.env.STREAM_MENU_BUDGET_MS ?? 24_000);
// The hosts that take half a minute or never answer at all. They are not worth a slot in the
// first sweep, but every provider is the goal, so a third pass asks them on their own after
// the menu is already on screen.
const SLOW_PLAN = (
	process.env.STREAM_SLOW_PROVIDERS ?? 'animegg,anipm,anihq,pahenime,kaa,reanime,animenosub,anizone'
)
	.split(',')
	.map((p) => p.trim())
	.filter(Boolean);
const SLOW_PROVIDER_TIMEOUT_MS = Number(process.env.STREAM_SLOW_PROVIDER_TIMEOUT_MS ?? 45_000);
const SLOW_BUDGET_MS = Number(process.env.STREAM_SLOW_BUDGET_MS ?? 55_000);
// A cached answer this rich is already a menu, so a fill reuses it instead of scraping.
const MENU_ENOUGH = 3;
// A provider that just failed is not worth a second probe on the next episode.
const FAIL_TTL = 60_000;

export const MEDIA_HEADERS = {
	'user-agent':
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
	referer: 'https://flixcloud.cc/',
	origin: 'https://flixcloud.cc'
};

const mediaHeaders = (referer?: string): Record<string, string> => {
	if (!referer) return { ...MEDIA_HEADERS };
	const headers: Record<string, string> = { ...MEDIA_HEADERS, referer };
	try {
		headers.origin = new URL(referer).origin;
	} catch {
		/* keep the default origin */
	}
	return headers;
};

async function getJson(url: string, timeout = 25_000, signal?: AbortSignal): Promise<any> {
	const res = await call(url, {
		headers: { accept: 'application/json', 'user-agent': 'ReAnime/1.0 (+stream resolver)' },
		signal: signal
			? AbortSignal.any([signal, AbortSignal.timeout(timeout)])
			: AbortSignal.timeout(timeout)
	});
	if (!res.ok) {
		// The sibling names the failing upstream in the body; the message stays short so
		// the breaker's status check still recognises it.
		const body = await res.text().catch(() => '');
		const err = new Error(`resolver ${res.status}`) as Error & { body?: string };
		err.body = body.slice(0, 300);
		throw err;
	}
	return res.json();
}

let upUntil = 0;
let upValue = false;

/** Reachability probe, cached for a minute in both directions. */
export async function isUp(): Promise<boolean> {
	if (Date.now() < upUntil) return upValue;
	try {
		// A cold sibling Worker answers in seconds; 2.5 s marked it down and
		// then served that verdict for a minute.
		const res = await call(`${base()}/`, { signal: AbortSignal.timeout(2_000) });
		upValue = res.status < 500;
	} catch {
		upValue = false;
	}
	upUntil = Date.now() + (upValue ? 60_000 : 30_000);
	return upValue;
}

export const resolverBase = base;

/* --------------------------------------------------------------- resolve -- */

const cache = new Map<string, { at: number; value: ResolveResult }>();

// One flix GET answers both audio tracks at once, so it is cached by episode and not by
// language: the viewer who opens the dub after watching the sub pays nothing for the menu.
const flixCache = new Map<string, { at: number; rows: FlixServer[] }>();
const FLIX_TTL = Number(process.env.FLIX_CACHE_TTL_MS ?? 10 * 60_000);

const embedsFrom = (rows: FlixServer[], language: 'sub' | 'dub'): StreamSource[] =>
        rows
                .filter((row) => row.language === language)
                .map((row, index) => ({
                        id: `flix-${index + 1}`,
                        provider: 'flix',
                        server: row.name,
                        label: row.name,
                        type: 'embed' as const,
                        language: row.language,
                        url: '',
                        origin: row.url,
                        subtitles: [],
                        embed: { label: row.name, url: row.url }
                }));
// Which cache entry handed out a given upstream URL, so a 404 on that URL can drop
// the entry still telling everyone else to use it.
const owners = new Map<string, string>();

// Providers that have answered with streams before go first; the rest are
// only swept when the productive ones come back empty.
const productive = new Set<string>();
const RETRY_MS = Number(process.env.STREAM_RETRY_MS ?? 1_200);

/** Provider that last worked for a title: the next episode starts there. */
const preferred = new Map<string, string>();

/**
 * Providers describe subtitle tracks differently: some send `format`, others
 * only a `srclang` and a URL. Fall back to the file extension, then to WebVTT.
 */
export const subtitleFormat = (track: any): 'srt' | 'vtt' | 'ass' => {
	const normalise = (value: string) => (value === 'ssa' ? 'ass' : value);
	const declared = String(track?.format ?? '').toLowerCase();
	if (/^(srt|vtt|ass|ssa)$/.test(declared)) return normalise(declared) as 'srt' | 'vtt' | 'ass';
	const fromUrl = String(track?.url ?? '')
		.toLowerCase()
		.match(/\.(srt|vtt|ass|ssa)(?:[?#]|$)/)?.[1];
	return fromUrl ? (normalise(fromUrl) as 'srt' | 'vtt' | 'ass') : 'vtt';
};

const span = (raw: any): { start: number; end: number; title?: string } | undefined =>
	Number.isFinite(raw?.start) && Number.isFinite(raw?.end)
		? {
				start: Number(raw.start),
				end: Number(raw.end),
				title: raw.title ? String(raw.title) : undefined
			}
		: undefined;

const flatSpan = (start: unknown, end: unknown): { start: number; end: number } | undefined => {
	const s = Number(start);
	const e = Number(end);
	return Number.isFinite(s) && Number.isFinite(e) && e > s ? { start: s, end: e } : undefined;
};

const toSource = (stream: any, provider: string, language: 'sub' | 'dub'): StreamSource | null => {
	const origin = String(stream?.url ?? '').trim();
	if (!/^https?:\/\//i.test(origin)) return null;
	const type = stream?.type === 'mp4' ? 'mp4' : stream?.type === 'hls' ? 'hls' : null;
	if (!type) return null;

	const server = String(stream?.server ?? provider);
	const key = stream?.playlist_key
		? String(stream.playlist_key)
		: stream?.key
			? String(stream.key)
			: '';
	const referer = typeof stream?.referer === 'string' ? stream.referer.trim() : '';
	const query = signQuery(b64(origin), key ? b64(key) : '', referer ? b64(referer) : '');

	const subtitles: SubtitleTrack[] = (stream?.subtitles ?? [])
		.filter((s: any) => Boolean(s?.url))
		.map((s: any) => {
			const format = subtitleFormat(s);
			const label = String(s.label ?? s.language ?? s.srclang ?? 'Subtitles')
				.replace(/\s+/g, ' ')
				.trim();
			return {
				label,
				lang:
					String(s.srclang ?? s.language ?? '')
						.slice(0, 2)
						.toLowerCase() || 'en',
				format,
				url: `/api/v1/stream/subtitle?${signQuery(b64(String(s.url)), '', referer ? b64(referer) : '')}&f=${format}`,
				default: Boolean(s.default)
			};
		});

	return {
		id: `${provider}:${server}`,
		provider,
		server,
		label: server,
		type,
		language,
		url: type === 'hls' ? `/api/v1/stream/manifest?${query}` : `/api/v1/stream/media?${query}`,
		origin,
		originKey: key || undefined,
		referer: referer || undefined,
		subtitles,
		thumbnails: stream?.thumbnails_vtt
			? `/api/v1/stream/thumbnails?${signQuery(b64(String(stream.thumbnails_vtt)), '', referer ? b64(referer) : '')}`
			: undefined,
		intro: span(stream?.intro) ?? flatSpan(stream?.intro_start, stream?.intro_end),
		outro: span(stream?.outro) ?? flatSpan(stream?.outro_start, stream?.outro_end),
		chapters: Array.isArray(stream?.chapters)
			? stream.chapters
					.filter((c: any) => Number.isFinite(c?.start) && Number.isFinite(c?.end))
					.map((c: any) => ({
						start: Number(c.start),
						end: Number(c.end),
						title: String(c.title ?? '')
					}))
			: undefined
	};
};

async function fromProvider(
	provider: string,
	anilistId: string,
	ep: string,
	language: 'sub' | 'dub',
	timeoutMs = PROVIDER_TIMEOUT_MS,
	signal?: AbortSignal
): Promise<StreamSource[]> {
	// Re:ANIME is resolved here rather than through the resolver host: that host's embed
	// fetch is refused (403) and it spends thirty seconds discovering it, while the Worker
	// gets the same embed in a few hundred milliseconds (see `reanime.ts`).
	if (provider === 'reanime') {
		const rows = await reanimeRows(anilistId, ep, language);
		return rows.map((row) => toSource(row, provider, language)).filter(Boolean) as StreamSource[];
	}

	const data = await getJson(
		`${base()}/watch/${provider}/${anilistId}/${language}/${provider}-${ep}`,
		timeoutMs,
		signal
	);
	const rows: any[] = Array.isArray(data?.streams) ? data.streams : [];
	return rows.map((row) => toSource(row, provider, language)).filter(Boolean) as StreamSource[];
}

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

export interface ProviderProbe {
	provider: string;
	ok: boolean;
	status: 'ok' | 'empty' | 'error';
	ms: number;
	streams: number;
	kinds: string[];
	subtitles: number;
	detail?: string;
}

/**
 * Ask one provider for one episode and report what came back, without the
 * scoring, probing and merging the player path does. Diagnostics only: the
 * answer is the shape the sibling returned, so a provider that is down can be
 * told apart from one that simply does not carry the title.
 */
export async function probeProvider(
	provider: string,
	anilistId: string,
	ep: string,
	language: 'sub' | 'dub'
): Promise<ProviderProbe> {
	const startedAt = Date.now();
	try {
		// The probe is a health check, not a player: it waits far longer than the sweep does,
		// so a provider that is merely slow is not reported as broken.
		const sources = await fromProvider(
			provider,
			anilistId,
			ep,
			language,
			Number(process.env.STREAM_PROBE_TIMEOUT_MS ?? 20_000)
		);
		const ms = Date.now() - startedAt;
		const kinds = [...new Set(sources.map((s) => s.type))];
		return {
			provider,
			ok: sources.length > 0,
			status: sources.length ? 'ok' : 'empty',
			ms,
			streams: sources.length,
			kinds,
			subtitles: sources.reduce((n, s) => n + s.subtitles.length, 0)
		};
	} catch (err) {
		return {
			provider,
			ok: false,
			status: 'error',
			ms: Date.now() - startedAt,
			streams: 0,
			kinds: [],
			subtitles: 0,
			detail: [
				(err as Error)?.message ?? 'failed',
				((err as Error & { body?: string })?.body ?? '').replace(/\s+/g, ' ').slice(0, 160)
			]
				.filter(Boolean)
				.join(' · ')
		};
	}
}

/** One provider's answer: its sources, and the score that decides the winner. */
type Candidate = { provider: string; sources: StreamSource[]; score: number; verified: boolean };

interface Measurement {
	ok: boolean;
	seconds: number;
	/** The link itself is gone, so no retry can help. */
	hard?: boolean;
	status?: number;
}

/** A stream only counts if its bytes arrive and it is long enough to be an episode. */
async function measure(source: StreamSource): Promise<Measurement> {
	try {
		if (source.type === 'mp4') {
			const res = await fetch(source.origin, {
				headers: { ...mediaHeaders(source.referer), range: 'bytes=0-1048575' },
				signal: AbortSignal.timeout(6_000)
			});
			if (!res.ok && res.status !== 206) return { ok: false, seconds: 0 };
			const head = Buffer.from(await res.arrayBuffer());
			return { ok: true, seconds: mp4Duration(head) };
		}
		let manifest = await fetchManifest(source.origin, source.originKey, source.referer);
		for (let depth = 0; depth < 3; depth++) {
			const lines = manifest.split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
			if (!lines.length) return { ok: false, seconds: 0 };
			const target = lines[0];
			const upstream = new URL(target, 'http://placeholder/').searchParams.get('u');
			if (!upstream) return { ok: false, seconds: 0 };
			const url = Buffer.from(upstream, 'base64url').toString('utf8');
			if (/\.m3u8(\?|$)/i.test(url)) {
				manifest = await fetchManifest(url, source.originKey, source.referer);
				continue;
			}
			const seconds = playlistDuration(manifest);
			// A parsed playlist is not proof: providers hand out playlists whose every
			// segment answers 404, and a source like that strands the player on an
			// error card. One ranged read of the first segment settles it.
			if (seconds > 0) {
				try {
					const res = await fetch(url, {
						headers: { ...mediaHeaders(source.referer), range: 'bytes=0-1' },
						signal: AbortSignal.timeout(3_000)
					});
					if (res.status === 403 || res.status === 404 || res.status === 410)
						return { ok: false, seconds: 0 };
					return { ok: true, seconds };
				} catch {
					return { ok: true, seconds };
				}
			}
			// A manifest that parsed is already a playable source. The byte probe is a
			// confidence boost, not a gate: several CDNs refuse a range request from
			// an edge while serving the browser happily.
			try {
				const res = await fetch(url, {
					headers: { ...mediaHeaders(source.referer), range: 'bytes=0-1' },
					signal: AbortSignal.timeout(3_000)
				});
				const ok =
					(res.ok || res.status === 206) &&
					!/text\/html/i.test(res.headers.get('content-type') ?? '');
				return { ok: ok || seconds > 0, seconds };
			} catch {
				return { ok: seconds > 0, seconds };
			}
		}
		return { ok: false, seconds: 0 };
	} catch (err) {
		// A 404 is the CDN saying the link is gone; a timeout or a 5xx is often the edge
		// being refused where the player is not, so those sources stay in the menu.
		const status = Number(/manifest (\d{3})/.exec((err as Error)?.message ?? '')?.[1] ?? 0);
		// Only a link the CDN says does not exist is dead for good. A 403 or a 5xx is often one
		// edge of a CDN refusing one datacentre, and the same URL plays from the next request.
		const hard = status === 404 || status === 410;
		return { ok: false, seconds: 0, hard, status };
	}
}

const FULL_EPISODE = 120;

/**
 * Resolve a playable source list. Every provider is asked at once inside one time
 * budget; the first full-length result wins, and a shorter clip is kept as a fallback
 * so the player still has something to show.
 */
/**
 * A provider that just failed three times in a row is not asked again for a minute:
 * the sweep is a race against the first playable manifest, and a dead host only
 * costs the other providers time.
 */
/**
 * Aggregate counters for `/api/v1/stream/diagnostics`: which path a resolve took, how long
 * it took, and how each provider has been behaving. No titles, no URLs — a dead host and a
 * cache that is not hitting are the two things a stopwatch alone cannot show.
 */
export const resolverStats = {
	resolves: 0,
	memoryHits: 0,
	edgeHits: 0,
	sweeps: 0,
	failures: 0,
	lastMs: 0,
	lastPath: '' as string,
	slowestMs: 0,
	providers: {} as Record<string, { ok: number; fail: number; openUntil: number }>
};

const providerStat = (provider: string) => {
	const row = (resolverStats.providers[provider] ??= { ok: 0, fail: 0, openUntil: 0 });
	return row;
};

/**
 * A row that answers 404 at the segment is a dead row, not a slow one: the playlist still
 * resolves, so nothing evicts it, and the pin keeps handing it to every viewer until it
 * expires. The fingerprint is the host plus the asset folder, which is what changes when a
 * provider re-encodes an episode, so one dead row does not condemn the whole host.
 */
const deadRows = new Map<string, number>();
const DEAD_ROW_MS = Number(process.env.STREAM_DEAD_ROW_MS ?? 15 * 60_000);

export function streamFingerprint(url: string): string {
	try {
		const parsed = new URL(url);
		// Host plus the file's own folder. One segment is not enough: providers that serve every
		// episode from a versioned root (`/_v7/<file>/index.m3u8`) put the whole catalogue in one
		// bucket, so a 404 on one file condemned three healthy rows along with it.
		const parts = parsed.pathname.split('/').filter(Boolean).slice(0, 2);
		return parts.length ? `${parsed.host}/${parts.join('/')}` : parsed.host;
	} catch {
		return '';
	}
}

/**
 * A master playlist and its segments rarely share a host: the master is on the API host and
 * the media on a bucket. Recording the link when a playlist is served lets a 404 on a
 * segment condemn the row it came from, which is the row a pin holds.
 */
const parents = new Map<string, string>();

export function linkStreamRow(childUrl: string, parentUrl: string): void {
	const child = streamFingerprint(childUrl);
	const parent = streamFingerprint(parentUrl);
	if (!child || !parent || child === parent) return;
	if (parents.size > 2000) parents.clear();
	parents.set(child, parent);
}

export function markStreamDead(url: string): void {
	const key = streamFingerprint(url);
	if (!key) return;
	deadRows.set(key, Date.now() + DEAD_ROW_MS);
	const parent = parents.get(key);
	if (parent) deadRows.set(parent, Date.now() + DEAD_ROW_MS);
}

/**
 * An upstream 5xx on a segment is usually a blip, so one is not enough to condemn a row.
 * Two inside a minute is a host that is gone, and the row leaves the menu for everyone
 * instead of being handed out until its pin expires.
 */
const strikes = new Map<string, { n: number; at: number }>();
const STRIKE_WINDOW_MS = 60_000;

export function noteStreamFault(url: string): void {
	const key = streamFingerprint(url);
	if (!key) return;
	const now = Date.now();
	const seen = strikes.get(key);
	const n = seen && now - seen.at < STRIKE_WINDOW_MS ? seen.n + 1 : 1;
	if (strikes.size > 2000) strikes.clear();
	strikes.set(key, { n, at: now });
	if (n >= 2) {
		strikes.delete(key);
		markStreamDead(url);
	}
}

/**
 * The head row is checked once per fingerprint per few minutes: enough that a viewer never
 * waits twice for the same answer, short enough that a row which dies mid-session is caught.
 */
const checkedRows = new Map<string, number>();
const CHECK_TTL_MS = Number(process.env.STREAM_CHECK_TTL_MS ?? 10 * 60_000);

export function streamRowChecked(url: string): boolean {
	const key = streamFingerprint(url);
	if (!key) return true;
	const at = checkedRows.get(key);
	return Boolean(at && Date.now() - at < CHECK_TTL_MS);
}

export function markStreamChecked(url: string): void {
	const key = streamFingerprint(url);
	if (!key) return;
	if (checkedRows.size > 2000) checkedRows.clear();
	checkedRows.set(key, Date.now());
}

export function streamRowDead(url: string): boolean {
	const key = streamFingerprint(url);
	if (!key) return false;
	const until = deadRows.get(key);
	if (!until) return false;
	if (until > Date.now()) return true;
	deadRows.delete(key);
	return false;
}

/** The state a slow resolve is usually hiding: open breakers and the cache size. */
export function resolverDiagnostics() {
	return {
		cache: { entries: cache.size, ttlMs: CACHE_TTL, failTtlMs: FAIL_TTL },
		breakers: [...breaker.entries()].map(([provider, state]) => ({
			provider,
			fails: state.fails,
			openForMs: Math.max(0, state.until - Date.now())
		})),
		stats: {
			...resolverStats,
			providers: Object.fromEntries(
				Object.entries(resolverStats.providers).map(([name, row]) => [
					name,
					{ ...row, open: row.openUntil > Date.now() }
				])
			)
		},
		// What the menu is hiding and why: a row that is dead, still on a strike, or already
		// checked this window. Without it a shrinking menu reads as a provider that stopped
		// answering.
		rows: {
			dead: [...deadRows.entries()]
				.filter(([, until]) => until > Date.now())
				.map(([key, until]) => ({ key, forMs: until - Date.now() })),
			strikes: [...strikes.entries()].map(([key, state]) => ({
				key,
				n: state.n,
				ageMs: Date.now() - state.at
			})),
			checked: [...checkedRows.values()].filter((at) => Date.now() - at < CHECK_TTL_MS).length
		}
	};
}

const breaker = new Map<string, { fails: number; until: number }>();
const BREAKER_THRESHOLD = 3;
const BREAKER_COOLDOWN_MS = 60_000;
const breakerOpen = (provider: string): boolean => {
	const state = breaker.get(provider);
	return Boolean(state && state.until > Date.now());
};
const breakerFail = (provider: string): void => {
	providerStat(provider).fail += 1;
	const state = breaker.get(provider) ?? { fails: 0, until: 0 };
	state.fails += 1;
	if (state.fails >= BREAKER_THRESHOLD) {
		state.until = Date.now() + BREAKER_COOLDOWN_MS;
		state.fails = 0;
		providerStat(provider).openUntil = state.until;
	}
	breaker.set(provider, state);
};
const breakerPass = (provider: string): void => {
	const stat = providerStat(provider);
	stat.ok += 1;
	stat.openUntil = 0;
	breaker.delete(provider);
};

async function resolveStreamsInner(
	anilistId: string | number,
	ep: string | number,
	language: 'sub' | 'dub' = 'sub',
	options: {
		fast?: boolean;
		slow?: boolean;
		all?: boolean;
		only?: string[];
		budgetMs?: number;
		origin?: string;
	} = {}
): Promise<ResolveResult> {
	// The default answer is the whole menu: every provider that carries the episode is asked
	// and all of them are returned, because the player needs a second and a third button when
	// the first source dies. `fast` is the player's first call, where one playable source is
	// enough to start the video; the rest arrive by the second, whole-menu call.
	const fast = Boolean(options.fast);
	const slow = Boolean(options.slow) && !fast;
	// `all` asks for the whole ladder even when a cached answer already holds a usable menu:
	// the page's background sweep wants every provider, not the first three that answered.
	const all = Boolean(options.all) && !fast;
	// `only` exists so a pre-warm sweep can name the hosts that answer us directly. A
	// provider behind the paid proxy must never be fetched ahead of a viewer: that quota is
	// for the viewer who actually asked for the episode, and one credit buys the URL a day.
	// A caller that names providers is a pre-warm, and a pre-warm must never reach a host
	// we pay a proxy for: that quota exists for the viewer who asked for this episode. A
	// named proxied host is dropped rather than honoured, so no script can spend it.
	const proxied = new Set(
		(process.env.STREAM_PROXIED ?? 'animeheaven,anipm')
			.split(',')
			.map((p) => p.trim())
			.filter(Boolean)
	);
	const named = options.only?.filter((p) => !proxied.has(p));
	if (options.only?.length && !named?.length)
		return {
			ok: false,
			reason: 'Only proxied providers were named, and a pre-warm may not spend that quota.'
		};
	const allow = named?.length ? new Set(named) : null;
	const PROVIDERS = allow ? PROVIDERS_ALL.filter((p) => allow.has(p)) : PROVIDERS_ALL;
	const SHORTLIST = allow ? SHORTLIST_ALL.filter((p) => allow.has(p)) : SHORTLIST_ALL;
	if (!PROVIDERS.length) return { ok: false, reason: 'No provider was allowed to answer.' };
	const id = String(anilistId ?? '').trim();
	if (!/^\d+$/.test(id))
		return { ok: false, reason: 'This title has no AniList id to match providers against.' };

	const cacheKey = `${id}:${ep}:${language}`;
	// A one-source answer is not a menu: only `fast` may reuse it.
	const enough = (value: ResolveResult): boolean =>
		value.ok && (fast || (!all && value.sources.length >= MENU_ENOUGH));
	// A cached one-source answer is not a menu, but it is a free button: the menu sweep keeps
	// it and asks only the providers it does not already have, so the first viewer's second
	// call does not repeat the scrape the first call just did.
	let seed: ResolveResult | null = null;
	const hit = cache.get(cacheKey);
	if (!slow && hit && Date.now() - hit.at < (hit.value.ok ? CACHE_TTL : FAIL_TTL)) {
		if (enough(hit.value)) return { ...hit.value, cache: 'memory' };
		if (hit.value.ok && hit.value.sources.length) seed = hit.value;
	}
	// The isolate map is per isolate; the edge cache is what makes a second resolve
	// anywhere in the network instant instead of another nine-second sweep.
	const edge = getEdgeCache();
	const edgeKey = `https://ch.4kun.top/__stream-cache/${id}/${ep}/${language}`;
	if (edge) {
		try {
			const cached = await edge.match(edgeKey);
			if (cached) {
				const value = (await cached.json()) as ResolveResult;
				if (!slow && value?.ok && enough(value)) {
					if (!slow) cache.set(cacheKey, { at: Date.now(), value });
					return { ...value, cache: 'edge' };
				}
				if (value?.ok && value.sources?.length && !seed) seed = value;
			}
		} catch {
			/* an edge miss is not an error */
		}
	}

	// The provider embeds are the one thing that costs a single fast GET instead of a
	// scrape: `/api/flix/<id>/<ep>` returns both audio tracks at once, so the menu is
	// answered before any provider is asked. A viewer waits under a second, and the slower
	// hosts still land on the next call, which is why this answer is not written to the
	// resolve cache: a `slow` or `all` sweep must still be able to fill the menu in.
	{
		const key = `${id}:${String(ep)}`;
		const held = flixCache.get(key);
		let rows = held && Date.now() - held.at < FLIX_TTL ? held.rows : null;
		if (!rows) {
			const pulled = await v1Flix(id, ep, fast ? 1_200 : 1_600);
			if (pulled.length) {
				flixCache.set(key, { at: Date.now(), rows: pulled });
				rows = pulled;
			}
		}
		const embeds = rows ? embedsFrom(rows, language) : [];
		if (embeds.length && !slow) {
			const value: ResolveResult = {
				ok: true,
				provider: 'flix',
				sources: embeds,
				providers: [{ provider: 'flix', verified: true, note: 'ok' }]
			};
			// The edge entry is what makes a second viewer anywhere instant. A fuller sweep
			// replaces it only when that sweep has more rows to offer.
			if (edge) {
				try {
					const previous = await edge.match(edgeKey);
					const held = previous ? ((await previous.json()) as { sources?: unknown[] }) : null;
					const seen = held?.sources?.length ?? 0;
					if (seen <= embeds.length)
						await edge.put(
							edgeKey,
							new Response(JSON.stringify(value), {
								headers: {
									'content-type': 'application/json',
									'cache-control': 'public, max-age=180'
								}
							})
						);
				} catch {
					/* a failed write is only a missed shortcut */
				}
			}
			return { ...value, cache: 'memory' };
		}
	}


	// 4kun.top's own backend answers with the servers already resolved — one GET per
	// provider, no scrape and no cold start — so it is asked first. Its payload carries the
	// same fields the local resolver produces, including the playlist key, which is what
	// lets the relay decode the manifest without another round trip.
	{
		const asked = allow ? V1_PROVIDERS.filter((p) => allow.has(p)) : V1_PROVIDERS;
		if (asked.length) {
			// The embeds are what the reference site plays; the HLS rows behind them
			// are the same servers with our relay in front, and they are tried second.
			const held = flixCache.get(`${id}:${String(ep)}`);
			const cachedFlix = held && Date.now() - held.at < FLIX_TTL ? held.rows : null;
			const [answers, flix] = await Promise.all([
				v1WatchAll(id, language, String(ep), asked, fast ? 3_000 : 4_000),
				cachedFlix ? Promise.resolve(cachedFlix) : v1Flix(id, ep, fast ? 2_000 : 3_000)
			]);
			if (!cachedFlix && flix.length)
				flixCache.set(`${id}:${String(ep)}`, { at: Date.now(), rows: flix });
			const sources: StreamSource[] = embedsFrom(flix, language);
                        for (const { provider, answer } of answers) {
                                for (const stream of answer.streams ?? []) {
					const source = toSource(
						{ ...stream, server: stream?.server ?? answer.server },
						provider,
						language
					);
					if (source) sources.push(source);
				}
			}
			if (sources.length) {
						const alive = await probed(sources, fast ? 1_800 : 2_500, options.origin ?? '');
						const value: ResolveResult = { ok: true, provider: alive[0].provider, sources: alive };
				cache.set(cacheKey, { at: Date.now(), value });
				if (edge) {
					try {
						await edge.put(
							edgeKey,
							new Response(JSON.stringify(value), {
								headers: {
									'content-type': 'application/json',
									'cache-control': 'public, max-age=180'
								}
							})
						);
					} catch {
						/* a failed write is only a missed shortcut */
					}
				}
				return { ...value, cache: 'memory' };
			}
		}
	}

	// The reference player's own resolver, in our process. It answers a cold title in one to
	// two seconds for sub and under one for dub, because there is no API hop and no cold
	// start — the provider code runs here, each host on its own deadline, and the first
	// answer is the one the viewer gets. The remote catalogue is the fallback for hosts this
	// module does not carry, not the first thing we ask.
	const hosted = new Set(['reanime', 'kaa', 'anikoto']);
	const usable = allow ? [...allow].filter((p) => hosted.has(p)) : [...hosted];
	if (usable.length) {
		try {
			const row = catalog().anime.find((a) => String(a.anilist_id ?? '') === String(id));
			const media = row
				? {
						id: Number(row.anilist_id),
						idMal: Number(row.mal_id) || null,
						title: {
							english: row.title?.english || null,
							romaji: row.title?.romaji || null,
							native: row.title?.native || null
						},
						status: row.raw_status || row.status,
						format: row.format,
						episodes: row.episodes,
						seasonYear: row.season_year,
						genres: row.genres,
						synonyms: []
					}
				: null;
			const local = await resolveInProcess(id, String(ep), language, {
				all: !fast,
				capMs: fast ? 3_200 : 6_000,
				media
			});
			console.log(
				`[v1] ${id}/${ep}/${language} ${local.ms}ms answers=${local.answers.map((a) => `${a.provider}:${a.ms}`).join(',') || 'none'} failures=${local.failures.map((f) => `${f.provider}:${f.error.slice(0, 50)}`).join(',') || 'none'}`
			);
			const sources: StreamSource[] = [];
			for (const answer of local.answers) {
				if (!usable.includes(answer.provider)) continue;
				for (const stream of answer.streams) {
					const source = toSource(stream, answer.provider, language);
					if (source) sources.push(source);
				}
			}
			if (sources.length) {
				const value: ResolveResult = { ok: true, provider: sources[0].provider, sources };
				cache.set(cacheKey, { at: Date.now(), value });
				if (edge) {
					try {
						await edge.put(
							edgeKey,
							new Response(JSON.stringify(value), {
								headers: {
									'content-type': 'application/json',
									'cache-control': 'public, max-age=180'
								}
							})
						);
					} catch {
						/* a failed write is only a missed shortcut */
					}
				}
				return { ...value, cache: 'memory' };
			}
		} catch {
			/* a broken host must not cost the remote fallback its turn */
		}
	}

	// The probe is advisory: a sweep that answers proves the resolver is up, so its
	// verdict is only consulted when nothing came back.
	const upCheck = isUp();

	const deadline = Date.now() + (slow ? SLOW_BUDGET_MS : (options.budgetMs ?? BUDGET_MS));
	const first = preferred.get(id);
	const rest = PROVIDERS.filter((p) => p !== first);
	const queue = [
		...(first ? [first] : []),
		...rest.filter((p) => productive.has(p)),
		...rest.filter((p) => !productive.has(p))
	].filter((provider) => !breakerOpen(provider));
	// The probe answers "who has this episode", but it costs one `/episodes` call for every
	// provider named, and a cold one of those runs past its budget. The fast path keeps it for
	// the case where the shortlist is longer than the slots; the menu skips it and plans by
	// expected answer time instead, because a probe that times out would decide nothing.
	const probe =
		fast && PROVIDER_LIMIT < SHORTLIST.length
			? await availability(
					id,
					String(ep),
					language,
					SHORTLIST.filter((provider) => !breakerOpen(provider))
				)
			: null;
	const hits = probe ? queue.filter((provider) => probe.has(provider)) : [];
	const confirmed = new Set(hits);
	// The menu's own order: the shortlist first, then the providers known to answer with
	// streams, then whatever is left in `PROVIDERS` order.
	const preferredOrder = [
		...MENU_PREFERENCE,
		...SHORTLIST.filter((p) => !MENU_PREFERENCE.includes(p)),
		...PROVIDERS.filter((p) => !SHORTLIST.includes(p) && !MENU_PREFERENCE.includes(p))
	];
	const menuOrder = (list: string[]) =>
		[...list].sort((a, b) => preferredOrder.indexOf(a) - preferredOrder.indexOf(b));
	const seeded = new Set((fast ? [] : (seed?.sources ?? [])).map((source) => source.provider));
	const planned = fast
		? [
				...hits,
				...queue.filter((provider) => !confirmed.has(provider) && SHORTLIST.includes(provider)),
				...queue.filter((provider) => !confirmed.has(provider) && !SHORTLIST.includes(provider))
			].slice(0, PROVIDER_LIMIT)
		: slow
			? SLOW_PLAN.filter((provider) => !breakerOpen(provider))
			: // The menu answers "what can I watch this on", so it asks every provider rather than the
				// ones the breaker happens to like today: a host that failed one title still carries this
				// one, and dropping it silently is what left titles with a single button.
				menuOrder(PROVIDERS.filter((provider) => !seeded.has(provider))).slice(
					0,
					MENU_PROVIDER_LIMIT
				);
	const tried: string[] = [];
	const flaky: string[] = [];
	// Providers that answered 'nothing' on the first ask: the sibling fills its own cache
	// between two calls, so an empty answer is worth one more question.
	const empty: string[] = [];
	const refused: string[] = [];
	const pool: Candidate[] = [];
	let best: Candidate | null = null;

	/** Fetch and score one provider; null when it has nothing measurable. */
	const notes = new Map<string, string>();
	const diagnostics = () =>
		notes.size ? ` Details: ${[...notes].map(([p, why]) => `${p} ${why}`).join('; ')}` : '';
	const attempt = async (provider: string, timeoutMs: number, signal?: AbortSignal) => {
		let sources: StreamSource[];
		try {
			sources = await fromProvider(provider, id, String(ep), language, timeoutMs, signal);
		} catch (err) {
			const message = (err as Error)?.message ?? 'failed';
			notes.set(provider, message);
			// The sibling answers 5xx when a provider does not carry the title at all. Counting
			// that as an outage opened every breaker after three obscure titles, leaving the
			// next popular one with no providers.
			if (!/^resolver \d{3}$/.test(message)) breakerFail(provider);
			throw err;
		}
		if (!sources.length) {
			notes.set(provider, 'no streams');
			empty.push(provider);
			return null;
		}
		breakerPass(provider);
		// Providers often list one CDN several times and a second CDN that answers
		// where the first is blocked, so probe each distinct origin before choosing.
		const byOrigin = new Map<string, StreamSource>();
		for (const source of sources)
			if (!byOrigin.has(source.origin)) byOrigin.set(source.origin, source);
		const probes = [...byOrigin.entries()].slice(0, 1);
		// A provider that already played in this isolate is trusted: the probe only ranks
		// sources, and it is the last second the player waits for.
		const measured: Measurement[] = productive.has(provider)
			? probes.map(() => ({ ok: true, seconds: 0 }))
			: await Promise.race([
					Promise.all(probes.map(([, source]) => measure(source))),
					new Promise<Measurement[]>((resolve) =>
						setTimeout(
							() => resolve(probes.map(() => ({ ok: false, seconds: 0 }))),
							PROBE_BUDGET_MS
						)
					)
				]);
		const reachable = new Set(probes.filter((_, i) => measured[i].ok).map(([origin]) => origin));
		const seconds = measured.reduce(
			(max, item) => (item.ok && item.seconds > max ? item.seconds : max),
			0
		);
		// The probe runs from the Worker's egress, which several CDNs refuse while a
		// real browser sails through. An unreachable probe lowers the rank; it never
		// discards a source the resolver returned.
		const verified = reachable.size > 0;
		if (!verified)
			notes.set(provider, `probe unreachable (${probes.map(([o]) => new URL(o).host).join(', ')})`);
		const score =
			(verified ? 0 : -400) +
			(seconds >= FULL_EPISODE ? 1000 : 0) +
			(sources.some((s) => s.subtitles.length) ? 200 : 0) +
			seconds;
		const ordered = verified
			? [
					...sources.filter((s) => reachable.has(s.origin)),
					...sources.filter((s) => !reachable.has(s.origin))
				]
			: sources;
		return { provider, sources: ordered, score, verified };
	};

	/** Apply one provider's answer as soon as it lands, so a slow sibling cannot hold it. */
	const runProvider = async (
		provider: string,
		timeoutMs = PROVIDER_TIMEOUT_MS,
		signal?: AbortSignal
	) => {
		const startedAt = Date.now();
		try {
			const candidate = await attempt(provider, timeoutMs, signal);
			notes.set(provider, `${Date.now() - startedAt}ms`);
			if (!candidate) return null;
			pool.push(candidate);
			productive.add(candidate.provider);
			if (!best || candidate.score > best.score) best = candidate;
			return candidate;
		} catch (err) {
			const message = (err as Error)?.message ?? '';
			// A 5xx is a scrape that failed, not a title that is absent: it is worth one retry.
			if (/^resolver \d{3}$/.test(message)) refused.push(provider);
			else flaky.push(provider);
			return null;
		}
	};
	// A window that refills as answers land, rather than waves: a wave waits for its slowest
	// member before the next provider is even asked, which is how a title carried by the
	// fourth provider took fourteen seconds. The window stays small because the sibling
	// resolver queues its own provider fetches — asking all fifteen at once made eleven of
	// them time out, which is slower than asking four at a time.
	// Every planned provider is asked at once and the first playable answer ends the wait.
	// The shortlist is ordered by how fast a provider answers, so the expected winner is the
	// first request sent; a provider that is still scraping when one has answered is
	// cancelled rather than waited for, because its button is worth less than the seconds
	// the viewer would spend on a spinner. One stream is enough to start the player.
	const controller = new AbortController();
	let firstPlayable: Candidate | null = null;
	if (fast) {
		const tasks = planned.map((provider) => {
			tried.push(provider);
			return runProvider(provider, PROVIDER_TIMEOUT_MS, controller.signal);
		});
		// An empty answer rejects, so a provider that carries nothing cannot end the race.
		const firstAnswer = Promise.any(
			tasks.map((task) =>
				task.then((candidate) => (candidate ? candidate : Promise.reject(new Error('no streams'))))
			)
		).catch(() => null);
		firstPlayable = await Promise.race([
			firstAnswer,
			new Promise<null>((resolve) =>
				setTimeout(() => resolve(null), Math.max(0, deadline - Date.now()))
			)
		]);
		if (firstPlayable) {
			// A sibling that answered in the same instant keeps its menu button.
			await Promise.race([
				Promise.allSettled(tasks),
				new Promise<void>((resolve) => setTimeout(resolve, FIRST_SUCCESS_GRACE_MS))
			]);
		}
	} else if (slow) {
		// The third pass: the hosts that need half a minute, asked together and given the time.
		// It answers with the first one that lands rather than the last: a button at thirty
		// seconds beats two buttons at fifty.
		const tasks = planned.map((provider) => {
			tried.push(provider);
			return runProvider(provider, SLOW_PROVIDER_TIMEOUT_MS, controller.signal);
		});
		await Promise.race([
			new Promise<void>((resolve) => {
				const tick = setInterval(() => {
					if (pool.length) {
						clearInterval(tick);
						resolve();
					}
				}, 250);
			}),
			Promise.all(tasks),
			new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, deadline - Date.now())))
		]);
		controller.abort();
	} else {
		// The resolver host queues its own provider scrapes, so eight at once makes each of
		// them slower than four at a time: the menu runs a small pool and lets the budget end
		// it. Every planned provider still finishes, so the answer carries the whole menu.
		// A seeded button counts towards the target: it is already in the answer.
		const seededCount = seed?.sources?.length ? 1 : 0;
		const pending = [...planned];
		const worker = async () => {
			for (let provider = pending.shift(); provider; provider = pending.shift()) {
				tried.push(provider);
				await runProvider(provider, MENU_PROVIDER_TIMEOUT_MS, controller.signal).catch(() => null);
				if (pool.length + seededCount >= MENU_TARGET_PROVIDERS) return;
			}
		};
		const workers = Array.from({ length: Math.min(MENU_CONCURRENCY, pending.length) }, worker);
		// Stop at the target, at the soft budget once three hosts have answered, or at the hard
		// budget — whichever comes first. A title only three hosts carry is worth the soft wait;
		// one nobody has still gets the whole budget before the empty answer goes out.
		const soft = Date.now() + MENU_SOFT_BUDGET_MS;
		const stop = new Promise<void>((resolve) => {
			const tick = () => {
				const now = Date.now();
				if (pool.length + seededCount >= MENU_TARGET_PROVIDERS) return resolve();
				if (now >= soft && pool.length + seededCount >= MENU_SOFT_MIN) return resolve();
				if (now >= deadline) return resolve();
				setTimeout(tick, 250);
			};
			tick();
		});
		await Promise.race([Promise.all(workers), stop]);
	}
	controller.abort();

	// Nothing answered. The sibling answers 5xx for a title it could not scrape on the
	// first try as often as it answers with streams, so the first few providers are asked
	// again — in parallel, because the player is still waiting.
	// Only the fast path spends the last-resort provider's minute: a whole-menu request has
	// already given every planned provider its full budget.
	if (!best && fast) {
		// The last-resort provider carries almost everything but is slow, so it is asked
		// only here, where the alternative is an empty player.
		const again = [...new Set([...refused, ...flaky, ...empty, ...planned, ...LAST_RESORT])]
			.filter((provider) => !breakerOpen(provider))
			.slice(0, 4);
		// Nothing plays, so the wait is already sunk: spend what is left of the budget on one
		// more ask instead of returning an empty menu the player cannot use.
		const patient = Math.min(RETRY_MS + PROVIDER_TIMEOUT_MS, deadline - Date.now());
		if (again.length && patient >= 1_000) {
			await Promise.race([
				Promise.all(again.map((provider) => runProvider(provider))),
				new Promise<void>((resolve) => setTimeout(resolve, patient))
			]);
		}
	}

	// The cached fast answer joins the pool as a candidate of its own, so a menu built only
	// from it still has a winner.
	if (!fast && seed?.sources?.length)
		pool.push({
			provider: seed.sources[0].provider,
			sources: seed.sources,
			score: 1,
			verified: true
		});
	if (!best && pool.length) best = [...pool].sort((a, b) => b.score - a.score)[0];
	// `best` is written from inside the provider tasks, so the compiler cannot narrow it
	// and the winner is read through one alias instead.
	const winner = best as Candidate | null;
	if (winner) preferred.set(id, winner.provider);
	// Four buttons on the fast path, one per provider before any provider gets a second: a
	// button that tries a different host is worth more to a stalled viewer than another CDN
	// of the one already playing. The menu asks for every provider that carries the episode.
	const cap = fast ? 4 : MENU_SOURCES;
	let merged: StreamSource[] = [];
	if (winner) {
		const seen = new Set<string>();
		const perProvider = new Map<string, number>();
		const push = (source: StreamSource) => {
			// Deduplicate on the stream URL itself: two CDNs of one provider are two
			// genuine sources, the same URL twice is a button that changes nothing.
			if (merged.length >= cap || seen.has(source.origin)) return;
			const used = perProvider.get(source.provider) ?? 0;
			if (used >= 2) return;
			perProvider.set(source.provider, used + 1);
			seen.add(source.origin);
			merged.push(source);
		};
		const others = [...pool]
			.filter((c) => c.provider !== winner.provider && c.sources.length)
			.sort((a, b) => b.score - a.score);
		// Round one is one source per provider, so every host that carries the episode earns a
		// button before any host gets a second. Round two fills the remaining slots with the
		// runners-up.
		const ladder: StreamSource[] = [];
		for (let round = 0; round < 2; round++) {
			for (const candidate of [winner, ...others]) {
				const source = candidate.sources[round];
				if (!source) continue;
				ladder.push(
					round === 0 && candidate !== winner
						? {
								...source,
								id: `${candidate.provider}:${source.id}`,
								label: `${source.label} · ${candidate.provider}`
							}
						: source
				);
			}
		}
		ladder.forEach(push);
		// A button that cannot open is worse than no button: the extra sources are measured
		// through the same path the player takes, and a dead one is dropped instead of offered.
		// The winner was measured when it was ranked, so it is never in question.
		if (!fast && merged.length > 1) {
			const extras = merged.slice(1);
			const checks = await Promise.race([
				Promise.allSettled(extras.map((source) => measure(source))),
				new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000))
			]);
			if (checks) {
				const dead = new Set<StreamSource>();
				checks.forEach((result, index) => {
					const source = extras[index];
					if (result.status === 'rejected' || result.value.ok) return;
					// A source that cannot open is not offered, and the reason is left in the
					// provider note: "why is this host missing from the menu" is the question.
					const why = result.value.status ? `http ${result.value.status}` : 'timeout';
					notes.set(
						source.provider,
						`${notes.get(source.provider) ?? 'ok'} · ${source.label} ${why}`
					);
					dead.add(source);
				});
				if (dead.size) merged = merged.filter((source) => !dead.has(source));
			}
		}
		// Two providers can hand out the same embed name, and two buttons reading the same
		// word is a coin toss for the viewer.
		const labels = new Set<string>();
		for (const source of merged) {
			if (labels.has(source.label)) source.label = `${source.label} · ${source.provider}`;
			labels.add(source.label);
		}
	}

	const providerNotes: ProviderNote[] = [...pool]
		.sort((a, b) => b.score - a.score)
		.map((c) => ({ provider: c.provider, verified: c.verified, note: notes.get(c.provider) }));
	const value: ResolveResult = winner
		? { ok: true, provider: winner.provider, sources: merged, providers: providerNotes }
		: (await upCheck)
			? {
					ok: false,
					reason: `No provider had episode ${ep} (tried ${tried.join(', ')}).${diagnostics()}`
				}
			: {
					ok: false,
					reason: `The episode resolver at ${base()} is not answering.`
				};
	cache.set(cacheKey, { at: Date.now(), value });
	if (value.ok) for (const source of value.sources) owners.set(source.url, cacheKey);
	if (edge && value.ok) {
		try {
			await edge.put(
				edgeKey,
				new Response(JSON.stringify(value), {
					headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=180' }
				})
			);
		} catch {
			/* caching is an optimisation */
		}
	}
	return value;
}

/**
 * Forget the resolution that handed out `url`. Called when the CDN answers 403/404
 * for it: the link is dead, so keeping it cached only spreads the failure.
 */
/**
 * The public entry point, wrapped so every resolve reports which path it took and how long
 * it held the request. The counters are what `/api/v1/stream/diagnostics` answers with.
 */
/**
 * Which of these servers answer, first.
 *
 * A provider's list is ordered by the provider, not by health: the first entry can
 * be a playlist whose segments 404 while the fourth plays, and the player finds that
 * out on a black screen. A manifest that answers proves nothing — the segments are
 * what the decoder needs — so the probe walks the same hops the player would: master,
 * variant, first segment. The answer only reorders the menu; a host that is slow to
 * wake is still offered, one button further along.
 */
async function probed(sources: StreamSource[], budgetMs: number, base: string): Promise<StreamSource[]> {
	if (sources.length < 2 || !base) return sources;
	const at = (path: string) => new URL(path, base).toString();
	const relayLine = (text: string, kind: 'manifest' | 'segment'): string | null => {
		const line = text
			.split('\n')
			.map((row) => row.trim())
			.find((row) => row.startsWith(`/api/v1/stream/${kind}`));
		return line ?? null;
	};
	const get = async (url: string): Promise<Response | null> => {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(budgetMs) });
			return res;
		} catch {
			return null;
		}
	};
	const plays = async (source: StreamSource): Promise<boolean> => {
		// An embed has no playlist of ours to walk, and the reference site already
		// picked it as the row worth offering first.
		if (source.type === 'embed' || !source.url) return true;
		const master = await get(at(source.url));
		if (!master?.ok) return false;
		let body = await master.text().catch(() => '');
		const variant = relayLine(body, 'manifest');
		if (variant) {
			const next = await get(at(variant));
			if (!next?.ok) return false;
			body = await next.text().catch(() => '');
		}
		const segment = relayLine(body, 'segment');
		if (!segment) return false;
		const head = await get(at(segment));
		if (!head) return false;
		await head.body?.cancel().catch(() => {});
		return head.ok;
	};
	const checks = await Promise.all(sources.slice(0, 6).map(plays));
	// Order, never filter: a probe that fails is a hint about which server to try
	// first, not proof the link is dead, and the menu still needs every button.
	const alive = sources.filter((_, i) => checks[i]);
	const rest = sources.filter((_, i) => !checks[i]);
	return [...alive, ...rest];
}

export async function resolveStreams(
	anilistId: string | number,
	ep: string | number,
	language: 'sub' | 'dub' = 'sub',
	options: {
		fast?: boolean;
		slow?: boolean;
		all?: boolean;
		only?: string[];
		budgetMs?: number;
		origin?: string;
	} = {}
): Promise<ResolveResult> {
	const started = Date.now();
	resolverStats.resolves += 1;
	const value = await resolveStreamsInner(anilistId, ep, language, options);
	const ms = Date.now() - started;
	resolverStats.lastMs = ms;
	if (ms > resolverStats.slowestMs) resolverStats.slowestMs = ms;
	if (value.cache === 'memory') {
		resolverStats.memoryHits += 1;
		resolverStats.lastPath = 'memory';
	} else if (value.cache === 'edge') {
		resolverStats.edgeHits += 1;
		resolverStats.lastPath = 'edge';
	} else if (value.ok) {
		resolverStats.sweeps += 1;
		resolverStats.lastPath = 'sweep';
	} else {
		resolverStats.failures += 1;
		resolverStats.lastPath = 'fail';
	}
	for (const note of value.providers ?? []) if (note.verified) providerStat(note.provider).ok += 1;
	return value;
}

export function evictStreams(url: string): boolean {
	const key = owners.get(url);
	if (!key) return false;
	owners.delete(url);
	cache.delete(key);
	return true;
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
const RIFF_WEBP = (payload: Buffer): Buffer => {
	const head = Buffer.alloc(12);
	head.write('RIFF', 0, 'latin1');
	head.writeUInt32LE(4 + payload.length, 4);
	head.write('WEBP', 8, 'latin1');
	return Buffer.concat([head, payload]);
};

const looksLikeMedia = (buf: Buffer): boolean =>
	buf.length >= 4 &&
	(buf[0] === 0x47 ||
		['VP8 ', 'VP8L', 'VP8X'].includes(buf.subarray(0, 4).toString('latin1')) ||
		(buf.length >= 8 && buf.subarray(4, 8).toString('latin1') === 'ftyp'));

const unxor = (buf: Buffer): Buffer => {
	const out = Buffer.from(buf);
	for (let i = 0; i < out.length; i++) out[i] ^= FLIX_XOR[i % FLIX_XOR.length];
	return out;
};

/**
 * Strip the wrapper and un-XOR a segment when the provider obfuscates it.
 * Sprite sheets arrive as a headerless VP8 payload, so their RIFF container is
 * rebuilt; anything already playable is passed through untouched.
 */
export function unwrapSegment(body: Buffer): Buffer {
	const isWebp =
		body.length > 12 &&
		body.subarray(0, 4).toString('latin1') === 'RIFF' &&
		body.subarray(8, 12).toString('latin1') === 'WEBP';
	const isPng =
		body.length > 8 &&
		body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	const payload = isWebp ? body.subarray(12) : isPng ? body.subarray(8) : null;
	const candidates = payload ? [payload, unxor(payload)] : [body, unxor(body)];
	const decoded = candidates.find(looksLikeMedia) ?? body;
	return decoded.subarray(0, 4).toString('latin1').startsWith('VP8') ? RIFF_WEBP(decoded) : decoded;
}

// Every URI in a playlist has to come back through us, or the player fetches it
// from the provider's origin and dies on the missing referer. The tag decides how
// the URL is proxied: playlists stay playlists, keys stay keys, everything else is
// media.
const URI_KINDS: [RegExp, 'manifest' | 'segment' | 'key'][] = [
	[/^#EXT-X-KEY/, 'key'],
	[/^#EXT-X-SESSION-KEY/, 'key'],
	[/^#EXT-X-MAP/, 'segment'],
	[/^#EXT-X-PART/, 'segment'],
	[/^#EXT-X-PRELOAD-HINT/, 'segment'],
	[/^#EXT-X-MEDIA/, 'manifest'],
	[/^#EXT-X-I-FRAME-STREAM-INF/, 'manifest'],
	[/^#EXT-X-RENDITION-REPORT/, 'manifest']
];

const kindForUri = (tag: string, uri: string): 'manifest' | 'segment' | 'key' => {
	const known = URI_KINDS.find(([re]) => re.test(tag));
	if (known) return known[1];
	if (/\.m3u8(\?|$)/i.test(uri)) return 'manifest';
	if (/\.key(\?|$)/i.test(uri)) return 'key';
	return 'segment';
};

export const rewrite = (
	manifest: string,
	baseUrl: string,
	playlistKey?: string,
	referer?: string
): string => {
	const proxied = (uri: string, kind: 'manifest' | 'segment' | 'key'): string => {
		const absolute = new URL(uri, baseUrl).toString();
		const query = signQuery(
			b64(absolute),
			playlistKey ? b64(playlistKey) : '',
			referer ? b64(referer) : ''
		);
		return `/api/v1/stream/${kind}?${query}`;
	};

	const lines = manifest.split(/\r?\n/).map((line) => {
		if (!line) return line;
		if (line.startsWith('#')) {
			// A tag can carry more than one URI (session keys, parts, hints), so
			// every occurrence is replaced rather than just the first.
			return line.replace(/URI="([^"]*)"/g, (_match, uri: string) =>
				uri ? `URI="${proxied(uri, kindForUri(line, uri))}"` : _match
			);
		}
		const kind = /\.m3u8(\?|$)/i.test(line) ? 'manifest' : 'segment';
		return proxied(line, kind);
	});
	return lines.join('\n');
};

export async function fetchManifest(
	url: string,
	playlistKey?: string,
	referer?: string
): Promise<string> {
	const res = await fetch(url, {
		headers: mediaHeaders(referer),
		signal: AbortSignal.timeout(20_000)
	});
	if (!res.ok) throw new Error(`manifest ${res.status}`);
	const body = Buffer.from(await res.arrayBuffer());
	return rewrite(decodeManifest(body, playlistKey), url, playlistKey, referer);
}

/**
 * Trust the bytes over the header: some providers label TS segments as images,
 * and a wrong content-type is enough for a picky player to refuse them.
 */
function segmentType(body: Buffer, upstream: string | null): string {
	if (body[0] === 0x47) return 'video/mp2t';
	if (body.subarray(4, 8).toString('latin1') === 'ftyp') return 'video/mp4';
	return upstream || 'application/octet-stream';
}

const MAX_SEGMENT_BYTES = 128 * 1024 * 1024;

const xorTsSync = (head: Buffer): boolean => {
	const sync = [0, 188, 376].filter((i) => i < head.length);
	return sync.length > 0 && sync.every((i) => (head[i] ^ FLIX_XOR[i % FLIX_XOR.length]) === 0x47);
};

/** A wrapped container or an XORed segment is the only thing that must be repaired. */
const needsUnwrap = (head: Buffer): boolean => {
	const riff = head.length > 12 && head.subarray(0, 4).toString('latin1') === 'RIFF';
	const png =
		head.length > 8 &&
		head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	return riff || png || xorTsSync(head);
};

/** Bytes that prove a segment is already playable, so it can be streamed as-is. */
const playableHead = (head: Buffer): boolean => {
	if (head.length < 8) return false;
	if (head[0] === 0x47) return true;
	const box = head.subarray(4, 8).toString('latin1');
	return ['ftyp', 'styp', 'moof', 'sidx', 'mdat', 'moov'].includes(box);
};

export interface SegmentResult {
	/** Present when the segment is passed straight through. */
	stream?: ReadableStream<Uint8Array>;
	/** Present when it had to be buffered and unwrapped. */
	body?: Buffer;
	type: string;
}

/**
 * Does this URL still serve media? The probe sends the same headers as playback, because a
 * CDN that gates on referer or user-agent answers a bare request with 403 - which read as
 * "the row is gone" and removed healthy servers from the menu one resolve at a time. It also
 * sends no range header: a partial request is not what the player makes, and some hosts
 * answer one with a 403 or a 404 for a file they serve whole.
 */
export async function probeSegment(
	url: string,
	referer?: string,
	budgetMs = 900
): Promise<'ok' | 'gone' | 'unknown'> {
	try {
		const res = await fetch(url, {
			headers: mediaHeaders(referer),
			signal: AbortSignal.timeout(budgetMs)
		});
		void res.body?.cancel().catch(() => {});
		if (res.ok) return 'ok';
		return [403, 404, 410].includes(res.status) ? 'gone' : 'unknown';
	} catch {
		return 'unknown';
	}
}

/**
 * Segments are the bulk of the traffic, so they are streamed. Only a segment that is
 * wrapped, XORed or mislabelled needs the whole body in memory to be repaired.
 */

export async function fetchSegment(url: string, referer?: string): Promise<SegmentResult> {
	const res = await fetch(url, {
		headers: mediaHeaders(referer),
		signal: AbortSignal.timeout(20_000)
	});
	if (!res.ok || !res.body) throw new Error(`segment ${res.status}`);

	const upstream = res.headers.get('content-type');
	const reader = res.body.getReader();
	const first = await reader.read();
	if (first.done) return { body: Buffer.alloc(0), type: segmentType(Buffer.alloc(0), upstream) };

	const head = Buffer.from(first.value);
	// Encryption (AES-128) leaves bytes that look like nothing, and they need no repair:
	// only a wrapped sprite or an XORed segment has to be rebuilt before it is sent.
	const streamable = playableHead(head) ? !/image\//i.test(upstream ?? '') : !needsUnwrap(head);
	if (streamable) {
		let sent = head.length;
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new Uint8Array(head));
			},
			async pull(controller) {
				const { done, value } = await reader.read();
				if (done) {
					controller.close();
					return;
				}
				sent += value.length;
				if (sent > MAX_SEGMENT_BYTES) {
					void reader.cancel('segment too large');
					controller.error(new Error('segment too large'));
					return;
				}
				controller.enqueue(value);
			},
			cancel(reason) {
				void reader.cancel(reason);
			}
		});
		// Encrypted TS arrives labelled image/* by some CDNs; hls.js ignores the type but a
		// native player will not, so the bytes are announced as what they decrypt to.
		const streamType = playableHead(head)
			? segmentType(head, upstream)
			: /^image\//i.test(upstream ?? '') || !upstream
				? 'video/mp2t'
				: upstream;
		return { stream, type: streamType };
	}

	const chunks: Buffer[] = [head];
	let total = head.length;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > MAX_SEGMENT_BYTES) {
			void reader.cancel('segment too large');
			throw new Error('segment too large');
		}
		chunks.push(Buffer.from(value));
	}
	const body = unwrapSegment(Buffer.concat(chunks));
	return { body, type: segmentType(body, upstream) };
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
