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
 * The two source rows the watch page lists. Upstream labels them HD-1 and HD-2
 * and both resolve to the same provider; `STREAM_HLS_URL_HD1` /
 * `STREAM_HLS_URL_HD2` let an operator split them across two origins.
 */
export function serversFor(animeId: string, episode: number | string, lang: 'sub' | 'dub'): ServerOption[] {
	const provider = process.env.STREAM_PROVIDER_LABEL?.trim() || 'Anivexa';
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
