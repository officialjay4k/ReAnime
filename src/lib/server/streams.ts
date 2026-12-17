/**
 * Playback sources for the watch page.
 *
 * We never relay a third-party stream: the page either plays an HLS manifest
 * that the operator controls (`STREAM_HLS_URL`) or frames an embed provider
 * that the operator names in `STREAM_EMBED_TEMPLATE`. The template takes
 * {id}, {episode}, {lang} and {title} placeholders, so pointing it at any
 * embed service is a configuration change rather than a code change.
 */

const DEFAULT_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export interface EmbedSource {
label: string;
url: string;
}

export function hlsUrl(): string {
return process.env.STREAM_HLS_URL?.trim() || DEFAULT_HLS;
}

export function embedSource(anime: {
id?: string;
anilist_id?: number | string;
mal_id?: number | string;
title?: string;
}, episode: number | string, lang: string): EmbedSource | null {
const template = process.env.STREAM_EMBED_TEMPLATE?.trim();
if (!template) return null;
const values: Record<string, string> = {
id: String(anime.anilist_id ?? anime.id ?? ''),
mal: String(anime.mal_id ?? ''),
title: encodeURIComponent(anime.title ?? ''),
episode: String(episode),
lang: lang === 'dub' ? 'dub' : 'sub'
};
const url = template.replace(/\{(\w+)\}/g, (match, key: string) =>
key in values ? values[key] : match
);
return { label: process.env.STREAM_EMBED_LABEL?.trim() || 'External', url };
}
