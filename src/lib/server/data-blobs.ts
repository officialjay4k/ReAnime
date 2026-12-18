/**
 * Snapshot readers that work both in the repo and inside a serverless bundle.
 *
 * A Vercel function only contains files the build imported, so the gzipped
 * snapshots are inlined as base64 and the big JSON catalogue as raw text. On
 * disk they still win, which keeps local edits live.
 */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dataPath } from './data-path';
import detailBlob from '../../../data/anime-detail.json.gz.b64?raw';
import relatedBlob from '../../../data/anime-related.json.gz.b64?raw';
import episodesBlob from '../../../data/episodes-full.json.gz.b64?raw';
import episodeMetaBlob from '../../../data/episodes-meta.json.gz.b64?raw';
import airingBlob from '../../../data/airing.json.gz.b64?raw';
import catalogText from '../../../data/search-catalog.json?raw';

const BLOBS: Record<string, string> = {
'anime-detail.json.gz': detailBlob,
'anime-related.json.gz': relatedBlob,
'episodes-full.json.gz': episodesBlob,
'episodes-meta.json.gz': episodeMetaBlob,
	'airing.json.gz': airingBlob
};

/** Gunzipped snapshot text, from disk when present and from the bundle otherwise. */
export function readGz(name: string): string {
const path = dataPath(name);
if (existsSync(path)) return gunzipSync(readFileSync(path)).toString('utf8');

const blob = BLOBS[name];
if (!blob) throw new Error(`no snapshot for ${name}`);
return gunzipSync(Buffer.from(blob, 'base64')).toString('utf8');
}

/** The 21k-row search catalogue, bundled as text rather than traced as a file. */
export function readSearchCatalog(): string {
return catalogText;
}
