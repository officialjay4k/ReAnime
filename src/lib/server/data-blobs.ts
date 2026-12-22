/**
 * Snapshot readers that work both in the repo and inside a serverless bundle.
 *
 * A Vercel or Workers bundle only contains files the build imported, so every
 * snapshot is inlined as base64 gzip. On disk they still win, which keeps local
 * edits live.
 */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dataPath } from '$lib/server/data-path';
import detailBlob from '../../../data/anime-detail.json.gz.b64?raw';
import relatedBlob from '../../../data/anime-related.json.gz.b64?raw';
import charactersBlob from '../../../data/characters.json.gz.b64?raw';
import episodesBlob from '../../../data/episodes-full.json.gz.b64?raw';
import episodeMetaBlob from '../../../data/episodes-meta.json.gz.b64?raw';
import airingBlob from '../../../data/airing.json.gz.b64?raw';
import catalogBlob from '../../../data/search-catalog.json.gz.b64?raw';
import tagsBlob from '../../../data/tags.json.gz.b64?raw';
import tagMembershipBlob from '../../../data/tag-membership.json.gz.b64?raw';
import peopleMembershipBlob from '../../../data/people-membership.json.gz.b64?raw';
import anilistExtrasBlob from '../../../data/anilist-extras.json.gz.b64?raw';

const BLOBS: Record<string, string> = {
	'anime-detail.json.gz': detailBlob,
	'anime-related.json.gz': relatedBlob,
	'characters.json.gz': charactersBlob,
	'episodes-full.json.gz': episodesBlob,
	'episodes-meta.json.gz': episodeMetaBlob,
	'airing.json.gz': airingBlob,
	'tags.json.gz': tagsBlob,
	'tag-membership.json.gz': tagMembershipBlob,
	'people-membership.json.gz': peopleMembershipBlob,
	'anilist-extras.json.gz': anilistExtrasBlob
};

/** Gunzipped snapshot text, from disk when present and from the bundle otherwise. */
export function readGz(name: string): string {
	const path = dataPath(name);
	if (existsSync(path)) return gunzipSync(readFileSync(path)).toString('utf8');

	const blob = BLOBS[name];
	if (!blob) throw new Error(`no snapshot for ${name}`);
	return gunzipSync(Buffer.from(blob, 'base64')).toString('utf8');
}

/**
 * The 21k-row search catalogue is 12 MB of JSON, which is what the bundle
 * carries gzipped; on disk it stays plain text so the snapshots can be edited.
 */
export function readSearchCatalog(): string {
	const path = dataPath('search-catalog.json');
	if (existsSync(path)) return readFileSync(path, 'utf8');
	return gunzipSync(Buffer.from(catalogBlob, 'base64')).toString('utf8');
}

const snapshots = new Map<string, unknown>();

/**
 * Parsed snapshot, cached only once it has been read successfully.
 *
 * A transient failure (memory pressure on a Worker, a short CPU budget, a
 * half-written file) used to be memoised as `{}`, which left that isolate
 * with no episodes or no detail rows for the rest of its life — the
 * "episode list is empty until you reload and land on another instance"
 * symptom. Failures are left uncached so the next request retries.
 */
export function loadSnapshot<T>(name: string): T {
	const hit = snapshots.get(name);
	if (hit !== undefined) return hit as T;
	const value = JSON.parse(readGz(name)) as T;
	snapshots.set(name, value);
	return value;
}
