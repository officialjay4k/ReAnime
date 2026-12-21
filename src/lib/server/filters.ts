/**
 * Tag / character / staff vocabularies for the search filters, plus which
 * titles carry them. Built from the captured detail snapshot by
 * `scripts/build-filter-index.mjs` and bundled as text so serverless deploys
 * keep working.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dataPath } from '$lib/server/data-path';
import { loadSnapshot } from '$lib/server/data-blobs';
import { searchCatalog } from '$lib/server/search-catalog';
import indexText from '../../../data/filter-index.json?raw';
import facetText from '../../../data/search-facets.json?raw';

interface FilterIndex {
	tags: string[];
	characters: string[];
	staff: string[];
	studios: string[];
	byAnime: Record<string, { t?: string[]; c?: string[]; s?: string[]; st?: string[] }>;
}

let cache: FilterIndex | null = null;

export function filterIndex(): FilterIndex {
	if (!cache) {
		const path = dataPath('filter-index.json');
		cache = JSON.parse(existsSync(path) ? readFileSync(path, 'utf8') : indexText) as FilterIndex;
	}
	return cache;
}

/** Most frequent names first: the dropdowns open on the popular ones. */
function top(key: 't' | 'c' | 's' | 'st', limit = 20): string[] {
	const counts = new Map<string, number>();
	for (const row of Object.values(filterIndex().byAnime)) {
		for (const name of row[key] ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, limit)
		.map(([name]) => name);
}

/** One page of a people/studio picker, filtered the way the original filters. */
export function facetValues(
	kind: 'characters' | 'staff' | 'studios',
	query: string,
	limit = 20
): string[] {
	const q = query.trim().toLowerCase();
	// The unfiltered picker is whatever the original listed when we looked.
	const captured = facetData().lists?.[kind];
	if (!q && captured?.length) return captured.slice(0, limit);
	const key = kind === 'characters' ? 'c' : kind === 'staff' ? 's' : 'st';
	const counts = new Map<string, number>();
	for (const row of Object.values(filterIndex().byAnime)) {
		for (const name of row[key] ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts.entries()]
		.filter(([name]) => !q || name.toLowerCase().includes(q))
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, limit)
		.map(([name]) => name);
}

/**
 * Counts per facet value, shaped like the original's `facets=true` payload.
 * The genre and tag keys follow the original's vocabulary order so pickers
 * built from this object list values exactly as the original does.
 */
/**
 * Counting every facet means one pass over the whole catalogue, which is 21k rows
 * of a 12 MB file, and the search page asks for it on every load. The counts only
 * move when the catalogue does, so the answer is kept for a minute instead of
 * recomputed per request; a catalogue swap shows up within that window.
 */
const FACET_TTL_MS = 60_000;
let facetMemo: { at: number; value: ReturnType<typeof computeFacetCounts> } | null = null;

export function facetCounts() {
	const now = Date.now();
	if (facetMemo && now - facetMemo.at < FACET_TTL_MS) return facetMemo.value;
	const value = computeFacetCounts();
	facetMemo = { at: now, value };
	return value;
}

function computeFacetCounts() {
	const vocab = facetVocabulary();
	const genres: Record<string, number> = {};
	const tags: Record<string, number> = {};
	for (const g of vocab.genres) genres[g] = 0;
	for (const t of vocab.tags) tags[t] = 0;

	const format: Record<string, number> = {};
	const season: Record<string, number> = {};
	const status: Record<string, number> = {};

	for (const anime of searchCatalog().anime) {
		for (const g of anime.genres ?? []) if (g in genres) genres[g] += 1;
		if (anime.format) format[anime.format] = (format[anime.format] ?? 0) + 1;
		if (anime.season) season[anime.season] = (season[anime.season] ?? 0) + 1;
		if (anime.status) status[anime.status] = (status[anime.status] ?? 0) + 1;
	}
	const harvested = tagCounts();
	for (const tag of Object.keys(tags)) tags[tag] = harvested[tag] ?? 0;

	const sortKeys = (o: Record<string, number>) =>
		Object.fromEntries(
			Object.keys(o)
				.sort()
				.map((k) => [k, o[k]])
		);
	return {
		format: sortKeys(format),
		genres,
		season: sortKeys(season),
		status: sortKeys(status),
		tags
	};
}

interface FacetData {
	facets: {
		genres: Record<string, number>;
		tags: Record<string, number>;
		format: Record<string, number>;
		season: Record<string, number>;
		status: Record<string, number>;
	};
	lists?: Partial<Record<'characters' | 'staff' | 'studios', string[]>>;
}

let facetCache: FacetData | null = null;

/** The original's facet snapshot: its vocabulary and picker lists. */
function facetData(): FacetData {
	if (!facetCache) {
		const path = dataPath('search-facets.json');
		facetCache = JSON.parse(existsSync(path) ? readFileSync(path, 'utf8') : facetText) as FacetData;
	}
	return facetCache;
}

function facetVocabulary() {
	const { genres, tags } = facetData().facets;
	return { genres: Object.keys(genres), tags: Object.keys(tags) };
}

interface TagMembership {
	tags: Record<string, string[]>;
	counts: Record<string, number>;
}

let tagCache: { members: Map<string, Set<string>>; counts: Record<string, number> } | null = null;

/**
 * Tag membership for the whole catalogue, harvested per tag from the original's
 * own search endpoint. Covers every title, unlike the detail snapshot.
 */
function tagMembership() {
	if (!tagCache) {
		const data = loadSnapshot<TagMembership>('tag-membership.json.gz');
		const members = new Map<string, Set<string>>();
		for (const [tag, ids] of Object.entries(data.tags))
			members.set(tag.toLowerCase(), new Set(ids));
		tagCache = { members, counts: data.counts };
	}
	return tagCache;
}

export function tagCounts(): Record<string, number> {
	return tagMembership().counts;
}

export function hasTags(animeId: string, values: string[]): boolean {
	const { members } = tagMembership();
	return values.every((value) => members.get(value.toLowerCase())?.has(animeId));
}

export function filterVocabulary() {
	return {
		genres: GENRES,
		tags: facetVocabulary().tags,
		characters: top('c'),
		staff: top('s'),
		studios: top('st')
	};
}

/** The genre names the upstream genre picker offers, in its order. */
export const GENRES = [
	'Action',
	'Action & Adventure',
	'Adventure',
	'Animation',
	'Avant Garde',
	'Award Winning',
	'Boys Love',
	'Comedy',
	'Crime',
	'Drama',
	'Ecchi',
	'Erotica',
	'Family',
	'Fantasy',
	'Girls Love',
	'Gourmet',
	'Hentai',
	'Horror',
	'Kids',
	'Mahou Shoujo',
	'Mecha',
	'Music',
	'Mystery',
	'Psychological',
	'Romance',
	'Sci-Fi',
	'Sci-Fi & Fantasy',
	'Science Fiction',
	'Slice of Life',
	'Sports',
	'Supernatural',
	'Suspense',
	'Thriller'
];

interface PeopleMembership {
	/** 2 when the payload stores hex positions into `ids` instead of raw ids. */
	v?: number;
	ids?: number[];
	staff?: Record<string, number[] | string>;
	characters?: Record<string, number[] | string>;
	studios?: Record<string, number[] | string>;
}

let peopleCache: {
	staff: Map<string, Set<number>>;
	character: Map<string, Set<number>>;
	studio: Map<string, Set<number>>;
	anilistBySlug: Map<string, number>;
} | null = null;

/**
 * Who worked on what, harvested per title from AniList (`scripts/harvest-people.mjs`).
 * The captured detail snapshot only covers a few hundred titles, so it made the
 * Staff/Character/Studio filters match a fraction of the reference's counts.
 */
function peopleIndex() {
	if (!peopleCache) {
		const data = loadSnapshot<PeopleMembership>('people-membership.json.gz');
		const table = data.ids ?? [];
		const toMap = (src?: Record<string, number[] | string>) => {
			const out = new Map<string, Set<number>>();
			for (const [name, value] of Object.entries(src ?? {})) {
				// The harvest stores "4f,83,1a2": positions into the id table, because a
				// million credits as JSON numbers would not fit in the Worker.
				const ids = Array.isArray(value)
					? value
					: String(value)
							.split(',')
							.map((at) => table[Number.parseInt(at, 16)])
							.filter((id) => typeof id === 'number');
				out.set(name.toLowerCase(), new Set(ids));
			}
			return out;
		};
		const anilistBySlug = new Map<string, number>();
		for (const anime of searchCatalog().anime)
			if (anime.anilist_id) anilistBySlug.set(anime.anime_id, anime.anilist_id);
		peopleCache = {
			staff: toMap(data.staff),
			character: toMap(data.characters),
			studio: toMap(data.studios),
			anilistBySlug
		};
	}
	return peopleCache;
}

/** Whether the harvest knows this name at all, i.e. whether its answer is complete. */
export function knowsPeople(kind: 'staff' | 'character' | 'studio', value: string): boolean {
	return peopleIndex()[kind].has(value.trim().toLowerCase());
}

/** `null` when the name never appears in the harvest, so the caller can fall back. */
function peopleMatch(
	animeId: string,
	kind: 'staff' | 'character' | 'studio',
	value: string
): boolean | null {
	const index = peopleIndex();
	const members = index[kind].get(value.trim().toLowerCase());
	if (!members) return null;
	const anilist = index.anilistBySlug.get(animeId);
	return anilist ? members.has(anilist) : false;
}

export function animeHas(
	animeId: string,
	kind: 'tag' | 'character' | 'staff' | 'studio',
	values: string[]
): boolean {
	if (!values.length) return true;
	return values.every((value) => {
		if (kind !== 'tag') {
			const known = peopleMatch(animeId, kind, value);
			if (known !== null) return known;
		}
		const row = filterIndex().byAnime[animeId];
		if (!row) return false;
		const key = kind === 'tag' ? 't' : kind === 'character' ? 'c' : kind === 'staff' ? 's' : 'st';
		return (row[key] ?? []).some((name) => name.toLowerCase() === value.toLowerCase());
	});
}
