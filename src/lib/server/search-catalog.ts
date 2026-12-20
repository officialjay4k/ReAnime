/**
 * Full searchable catalogue: the 21,261 titles the original site's search API
 * returns, in its own popularity order. Loaded from disk at runtime because the
 * snapshot is far too large to inline into the server bundle.
 */
import { readSearchCatalog } from '$lib/server/data-blobs';
import { availability } from '$lib/server/availability';
import type { Anime } from '$lib/server/store';

interface RawRow {
	anime_id: string;
	anilist_id?: number;
	title?: { english?: string; native?: string; romaji?: string };
	cover_image?: { large?: string; color?: string };
	format?: string;
	status?: string;
	genres?: string[];
	season?: string;
	season_year?: number;
	episodes?: number;
	duration?: string;
	subbed?: number;
	dubbed?: number;
	average_score?: number;
	popularity?: number;
	rating?: string;
	can_watch?: boolean;
	can_request?: boolean;
}

let cache: Anime[] | null = null;
let total = 0;

const normalize = (row: RawRow): Anime => {
	const english = row.title?.english || row.title?.romaji || row.title?.native || '';
	const romaji = row.title?.romaji || english;
	const native = row.title?.native || romaji;
	const cover = row.cover_image?.large ?? '';
	const status = row.status ?? 'Finished';
	const flags = availability({ status, subbed: row.subbed, dubbed: row.dubbed });
	return {
		anime_id: row.anime_id,
		anilist_id: row.anilist_id ?? 0,
		mal_id: 0,
		title: { english, native, romaji, user_preferred: english },
		description: '',
		cover_image: {
			color: row.cover_image?.color ?? '#1f2937',
			extra_large: cover,
			large: cover,
			medium: cover
		},
		banner_image: '',
		clearart: '',
		format: row.format ?? 'TV',
		status,
		raw_status: status.toUpperCase().replace(/[\s-]/g, '_'),
		genres: row.genres ?? [],
		season: row.season ?? 'WINTER',
		season_year: row.season_year ?? 0,
		episodes: row.episodes ?? 0,
		duration: row.duration ?? '',
		subbed: row.subbed ?? 0,
		dubbed: row.dubbed ?? 0,
		average_score: row.average_score ?? 0,
		mal_score: 0,
		popularity: row.popularity ?? 0,
		rating: row.rating ?? '',
		can_watch: flags.canWatch,
		can_request: flags.canRequest,
		studios: [],
		next_airing: null
	};
};

export function searchCatalog(): { total: number; anime: Anime[] } {
	if (!cache) {
		const raw = JSON.parse(readSearchCatalog()) as {
			total: number;
			anime: RawRow[];
		};
		total = raw.total;
		cache = raw.anime.map(normalize);
	}
	return { total, anime: cache };
}

let counterIndex: Map<string, { subbed: number; dubbed: number; episodes: number }> | null = null;

/**
 * Captured availability for one title, read from the full catalogue rather than
 * from the curated home snapshot, whose counters were taken earlier and drift.
 */
export function countersFor(animeId: string) {
	if (!counterIndex) {
		counterIndex = new Map();
		for (const a of searchCatalog().anime)
			counterIndex.set(a.anime_id, { subbed: a.subbed, dubbed: a.dubbed, episodes: a.episodes });
	}
	return counterIndex.get(animeId) ?? null;
}
