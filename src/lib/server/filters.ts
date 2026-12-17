/**
 * Tag / character / staff vocabularies for the search filters, plus which
 * titles carry them. Built from the captured detail snapshot by
 * `scripts/build-filter-index.mjs` and bundled as text so serverless deploys
 * keep working.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dataPath } from './data-path';
import indexText from '../../../data/filter-index.json?raw';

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

export function filterVocabulary() {
	const idx = filterIndex();
	return {
		genres: GENRES,
		tags: idx.tags,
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

export function animeHas(
	animeId: string,
	kind: 'tag' | 'character' | 'staff' | 'studio',
	values: string[]
): boolean {
	if (!values.length) return true;
	const row = filterIndex().byAnime[animeId];
	if (!row) return false;
	const key = kind === 'tag' ? 't' : kind === 'character' ? 'c' : kind === 'staff' ? 's' : 'st';
	const names = (row[key] ?? []).map((n) => n.toLowerCase());
	return values.every((v) => names.includes(v.toLowerCase()));
}
