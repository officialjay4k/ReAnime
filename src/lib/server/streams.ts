/**
 * Playback sources for the watch page.
 *
 * We never relay a third-party stream: the page either plays an HLS manifest
 * that the operator controls (`STREAM_HLS_URL`) or frames an embed provider
 * that the operator names in `STREAM_EMBED_TEMPLATE`. Both accept {id},
 * {episode} and {lang} placeholders, so a per-episode URL is configuration
 * rather than code.
 *
 * The in-repo placeholder ladder (`node scripts/make-stream.mjs`) is the
 * default so a fresh checkout plays something. In production the manifest is
 * served by the Cloudflare Worker in `workers/stream/`, which reads the same
 * ladder out of the R2 bucket.
 */

import { resolveStreams } from './anivexa';

const DEFAULT_HLS = '/streams/placeholder/master.m3u8';

/** The ladder shipped in `static/streams`, used when no worker is configured. */
export const placeholderLadder = DEFAULT_HLS;

export interface EmbedSource {
	label: string;
	url: string;
}

export interface ServerOption {
	id: string;
	label: string;
	quality: string;
	language: 'sub' | 'dub';
	provider: string;
	hls: string;
	/** 'mp4' plays natively, 'hls' needs hls.js. */
	kind?: 'hls' | 'mp4';
	subtitles?: { label: string; lang: string; url: string; default: boolean }[];
	embed: EmbedSource | null;
}

function fill(template: string, values: Record<string, string>): string {
	return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match));
}

export function hlsUrl(animeId?: string, episode: number | string = 1, lang = 'sub'): string {
	const template = process.env.STREAM_HLS_URL?.trim() || DEFAULT_HLS;
	return fill(template, {
		id: String(animeId ?? ''),
		episode: String(episode),
		ep: String(episode).padStart(2, '0'),
		lang: lang === 'dub' ? 'dub' : 'sub'
	});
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
		label: process.env.STREAM_EMBED_LABEL?.trim() || 'Anivexa',
		url: fill(template, values)
	};
}

/**
 * Servers listed in the watch page's menu. With the Anivexa sidecar running the
 * list is whatever providers actually answered for this episode; otherwise the
 * operator-configured ladder (or the in-repo placeholder) is used. Upstream
 * labels the first two rows HD-1/HD-2, which is why the first id stays `HD-2`.
 */
const PROBE_DEADLINE_MS = Number(process.env.STREAM_PROBE_DEADLINE_MS ?? 1500);

export async function serversFor(
	animeId: string,
	episode: number | string,
	lang: 'sub' | 'dub',
	anilistId?: number | string | null
): Promise<ServerOption[]> {
	const provider = process.env.STREAM_PROVIDER_LABEL?.trim() || 'Anivexa';
	// Provider probing can take tens of seconds cold; the watch page must not wait
	// on it, so a slow answer falls back to the configured ladder and warms for
	// the next visit.
	const live = anilistId
		? await Promise.race([
				resolveStreams(anilistId, episode, lang).catch(() => null),
				new Promise<null>((resolve) => setTimeout(() => resolve(null), PROBE_DEADLINE_MS))
			])
		: null;
	if (live?.sources.length) {
		return live.sources.map((source, index) => ({
			id: index === 0 ? 'HD-2' : `s${index + 1}`,
			label: source.label,
			quality: source.type === 'mp4' ? '720p' : '1080p',
			language: lang,
			provider: source.provider,
			hls: source.url,
			kind: source.type,
			subtitles: source.subtitles,
			embed: null
		}));
	}
	const embed = embedSource({ id: animeId }, episode, lang);
	const build = (id: 'HD-1' | 'HD-2', quality: string, language: 'sub' | 'dub'): ServerOption => {
		const override = process.env[`STREAM_HLS_URL_${id.replace('-', '')}`]?.trim();
		return {
			id,
			label: id,
			quality,
			language,
			provider,
			hls: override
				? fill(override, { id: animeId, episode: String(episode), lang: language })
				: hlsUrl(animeId, episode, language),
			embed
		};
	};
	return [build('HD-2', '1080p', lang), build('HD-1', '1080p', lang)];
}
