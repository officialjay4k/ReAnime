/**
 * Playback sources.
 *
 * A stream is only ever served from a URL this deployment controls: a row in the
 * `media` collection (operator-supplied HLS/MP4 plus subtitles), or the
 * `STREAM_HLS_URL` template. Nothing is scraped, relayed or proxied from a
 * third-party site — for titles we have no rights to serve, the watch page links
 * out to the official provider instead (see `availabilityFor`).
 *
 * The in-repo ladder (`static/streams/placeholder/master.m3u8`) plays when
 * `STREAM_DEMO=1`, so a fresh checkout can exercise the player without
 * pretending the video is an episode.
 */

import { createHmac } from 'node:crypto';
import { db } from '$lib/server/db';

const DEFAULT_HLS = '/streams/placeholder/master.m3u8';

/** Caption tracks shipped with the app, used by the operator-controlled ladder. */
const CAPTIONS: SubtitleTrack[] = [
	{ label: 'English', lang: 'en', url: '/subtitles/en.vtt', default: true }
];

const edgeBase = () => (process.env.STREAM_EDGE_URL?.trim() || '').replace(/\/+$/, '');

/**
 * Append `?e=&s=` for the edge when a signing secret is configured. Only URLs on
 * the configured edge host are signed; anything else is returned as-is.
 */
function signUrl(url: string): string {
	const secret = process.env.STREAM_SIGNING_SECRET?.trim();
	const edge = edgeBase();
	if (!secret || !edge || !url.startsWith(edge)) return url;
	let path: string;
	try {
		path = new URL(url).pathname;
	} catch {
		return url;
	}
	const key = path.replace(/^\/+/, '');
	const ttl = Number(process.env.STREAM_SIGNING_TTL ?? 6 * 3600);
	const expires = Math.floor(Date.now() / 1000) + (Number.isFinite(ttl) && ttl > 0 ? ttl : 21600);
	const signature = createHmac('sha256', secret)
		.update(
			`${key}
${expires}`
		)
		.digest('base64url');
	const separator = url.includes('?') ? '&' : '?';
	return `${url}${separator}e=${expires}&s=${signature}`;
}

export const placeholderLadder = DEFAULT_HLS;

export interface SubtitleTrack {
	label: string;
	lang: string;
	url: string;
	default: boolean;
}

export interface ServerOption {
	id: string;
	label: string;
	quality: string;
	language: 'sub' | 'dub';
	provider: string;
	hls: string;
	/** 'mp4' plays natively, 'hls' needs hls.js, 'embed' is the provider's own player. */
	kind?: 'hls' | 'mp4' | 'embed';
	subtitles?: SubtitleTrack[];
	/** WebVTT sprite sheet for the seek preview. */
	thumbnails?: string;
	intro?: { start: number; end: number; title?: string };
	outro?: { start: number; end: number; title?: string };
	chapters?: { start: number; end: number; title: string }[];
	embed: EmbedSource | null;
}

export interface EmbedSource {
	label: string;
	url: string;
}

/** An official place to watch a title, taken from the catalogue's external links. */
export interface Availability {
	site: string;
	url: string;
	/** Streaming services first, then info pages. */
	type: 'stream' | 'info';
	/** YouTube playlist or video id, when the official link is on YouTube. */
	youtube?: string;
}

function fill(template: string, values: Record<string, string>): string {
	return template.replace(/\{(\w+)\}/g, (match, key: string) =>
		key in values ? values[key] : match
	);
}

export function hlsUrl(animeId?: string, episode: number | string = 1, lang = 'sub'): string {
	const values = {
		id: String(animeId ?? ''),
		episode: String(episode),
		ep: String(episode).padStart(2, '0'),
		lang: lang === 'dub' ? 'dub' : 'sub'
	};
	const template = process.env.STREAM_HLS_URL?.trim();
	if (template) return signUrl(fill(template, values));
	const edge = edgeBase();
	if (edge) {
		// With an edge configured but no per-episode template, the published
		// placeholder ladder is the only key the deployment is guaranteed to have.
		const key = fill(process.env.STREAM_EDGE_KEY?.trim() || 'hls/placeholder/master.m3u8', values);
		return signUrl(`${edge}/${key.replace(/^\/+/, '')}`);
	}
	return DEFAULT_HLS;
}

export function embedSource(
	anime: {
		id?: string;
		anilist_id?: number | string;
		mal_id?: number | string;
		title?: string;
	},
	episode: number | string,
	lang: string
): EmbedSource | null {
	const template = process.env.STREAM_EMBED_TEMPLATE?.trim();
	if (!template) return null;
	const values: Record<string, string> = {
		id: String(anime.anilist_id ?? anime.id ?? ''),
		mal: String(anime.mal_id ?? ''),
		title: encodeURIComponent(anime.title ?? ''),
		episode: String(episode),
		lang: lang === 'dub' ? 'dub' : 'sub'
	};
	return {
		label: process.env.STREAM_EMBED_LABEL?.trim() || 'Embed',
		url: fill(template, values)
	};
}

/** Sources the operator uploaded for this episode, if any. */
export function mediaSources(
	animeId: string,
	episode: number | string,
	lang: 'sub' | 'dub'
): ServerOption[] {
	const rows = (db().media ?? []).filter(
		(row) =>
			row.anime_id === animeId &&
			Number(row.episode) === Number(episode) &&
			(row.lang ?? 'sub') === lang
	);
	return rows.map((row, index) => ({
		id: serverName(index),
		label: row.label || serverName(index),
		quality: '1080p',
		language: lang,
		provider: row.provider || 'local',
		hls: row.url,
		kind: row.kind ?? 'hls',
		subtitles: row.subtitles ?? [],
		embed: null
	}));
}

/**
 * Server menu for the watch page. Empty when we have nothing we are allowed to
 * play — the page then shows the official availability panel instead of a
 * placeholder video under an episode title.
 */
export async function serversFor(
	animeId: string,
	episode: number | string,
	lang: 'sub' | 'dub'
): Promise<ServerOption[]> {
	const owned = mediaSources(animeId, episode, lang);
	if (owned.length) return owned;

	const demo = process.env.STREAM_DEMO === '1';
	if (!demo && !process.env.STREAM_HLS_URL?.trim()) return [];

	const build = (id: 'HD-1' | 'HD-2', quality: string): ServerOption => {
		const override = process.env[`STREAM_HLS_URL_${id.replace('-', '')}`]?.trim();
		return {
			id,
			label: id,
			quality,
			language: lang,
			provider: process.env.STREAM_PROVIDER_LABEL?.trim() || 'local',
			hls: override
				? signUrl(fill(override, { id: animeId, episode: String(episode), lang }))
				: hlsUrl(animeId, episode, lang),
			kind: 'hls',
			subtitles: CAPTIONS,
			embed: null
		};
	};
	return [build('HD-2', '1080p'), build('HD-1', '1080p')];
}

/** YouTube playlist or video id from an official link, if it is one. */
export function youtubeId(url: string): string | null {
	try {
		const parsed = new URL(url);
		if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(parsed.hostname)) return null;
		const list = parsed.searchParams.get('list');
		if (list) return `list=${list}`;
		if (parsed.hostname.endsWith('youtu.be')) return parsed.pathname.slice(1) || null;
		const v = parsed.searchParams.get('v');
		if (v) return v;
		const embed = parsed.pathname.match(/\/embed\/([\w-]+)/);
		return embed ? embed[1] : null;
	} catch {
		return null;
	}
}

/** Privacy-preserving YouTube embed URL for a playlist (`list=…`) or a video id. */
export function youtubeEmbed(id: string): string {
	const base = 'https://www.youtube-nocookie.com/embed/';
	return id.startsWith('list=')
		? `${base}videoseries?list=${encodeURIComponent(id.slice(5))}`
		: `${base}${encodeURIComponent(id)}`;
}

/**
 * Where a title can legally be watched, derived from the catalogue's
 * `external_links`. Streaming rows come first, ordered by how likely they are to
 * carry the series in English.
 */
export function availabilityFor(
	links: { site?: string; url?: string; type?: string }[] | undefined | null
): Availability[] {
	const priority = [
		'Crunchyroll',
		'Netflix',
		'YouTube',
		'HIDIVE',
		'Amazon Prime Video',
		'Disney Plus',
		'Hulu',
		'Bilibili TV',
		'iQ',
		'Tubi TV'
	];
	const rows = (links ?? [])
		.filter((link) => link?.url && /^https?:/i.test(link.url))
		.map((link) => ({
			site: link.site || 'Official',
			url: link.url as string,
			type: (link.type === 'STREAMING' ? 'stream' : 'info') as 'stream' | 'info',
			youtube: link.type === 'STREAMING' ? (youtubeId(link.url as string) ?? undefined) : undefined
		}))
		.filter((row, index, all) => all.findIndex((other) => other.url === row.url) === index);

	const rank = (row: Availability) => {
		const index = priority.indexOf(row.site);
		return (row.type === 'stream' ? 0 : 100) + (index === -1 ? 50 : index);
	};
	return rows.sort((a, b) => rank(a) - rank(b));
}

/** The first official YouTube stream for a title, ready to embed. */
export function officialEmbed(
	links: { site?: string; url?: string; type?: string }[] | undefined | null
): EmbedSource | null {
	const row = availabilityFor(links).find((entry) => entry.type === 'stream' && entry.youtube);
	if (!row?.youtube) return null;
	return { label: 'YouTube', url: youtubeEmbed(row.youtube) };
}

/* ---------------------------------------------------------------- resolver -- */

export interface Playback {
	servers: ServerOption[];
	provider?: string;
	cache?: 'memory' | 'edge' | 'miss' | 'pinned';
	/** Human-readable reason the player has nothing to show. */
	error?: string;
	/** Which providers answered, and which refused the probe. */
	providers?: { provider: string; verified: boolean; note?: string }[];
	/** Where the milliseconds went, for the `server-timing` header. */
	timing?: { store: number; resolve: number };
}

/**
 * What the watch page plays for one episode: media this deployment owns, or a
 * provider stream resolved through the Anivexa API. The second path is what
 * makes every catalogue title playable; when it fails the caller gets the
 * reason, not an empty player.
 */
/**
 * Server slots follow the site's naming: the best source takes HD-2, the next
 * HD-1, and anything beyond that numbers upward.
 */
export function serverName(index: number): string {
	if (index === 0) return 'HD-2';
	if (index === 1) return 'HD-1';
	return `HD-${index + 1}`;
}

export async function resolvePlayback(
	animeId: string,
	anilistId: number | string | null | undefined,
	episode: number | string,
	lang: 'sub' | 'dub',
	options: {
		fast?: boolean;
		slow?: boolean;
		all?: boolean;
		only?: string[];
		budgetMs?: number;
		origin?: string;
	} = {}
): Promise<Playback> {
	const storeStart = Date.now();
	const owned = await serversFor(animeId, episode, lang);
	if (owned.length)
		return { servers: owned, timing: { store: Date.now() - storeStart, resolve: 0 } };

	const { resolveStreams } = await import('./anivexa');
	const id = String(anilistId ?? '').trim();
	if (!/^\d+$/.test(id)) {
		return {
			servers: [],
			error: 'This title has no AniList id, so no provider can be matched to it.'
		};
	}

	const resolveStart = Date.now();
	const resolved = await resolveStreams(id, episode, lang, options);
	const timing = { store: resolveStart - storeStart, resolve: Date.now() - resolveStart };
	if (!resolved.ok) return { servers: [], error: resolved.reason };

	// Two providers can hand out the same embed name, and two buttons reading the same word
	// is a coin toss for the viewer. A slot name like "HD-2" says nothing either, so it is
	// replaced by the provider it came from.
	const names = new Set<string>();
	const uniqueLabel = (base: string, provider: string) => {
		const pretty =
			provider === 'reanime' ? 'ReAnime' : provider.charAt(0).toUpperCase() + provider.slice(1);
		const stem = !base || /^HD-\d+$/i.test(base) ? pretty : base;
		let label = stem;
		for (let n = 2; names.has(label); n++) label = `${stem} ${n}`;
		names.add(label);
		return label;
	};
	const servers: ServerOption[] = resolved.sources
		.filter((source) => source.type !== 'embed' && source.url)
		.map((source, index) => ({
		id: serverName(index),
		label: uniqueLabel(source.server || serverName(index), source.provider),
		quality: 'auto',
		language: lang,
		provider: source.provider,
		hls: source.url,
		kind: source.type,
		subtitles: source.subtitles.map((track) => ({
			label: track.label,
			lang: track.lang,
			url: track.url,
			default: track.default
		})),
		thumbnails: source.thumbnails,
		intro: source.intro,
		outro: source.outro,
		chapters: source.chapters,
		embed: null
	}));
	return {
		timing,
		servers,
		provider: resolved.provider,
		cache: resolved.cache ?? 'miss',
		providers: resolved.providers
	};
}
