import { loadSnapshot } from '$lib/server/data-blobs';
import slugAliases from '../../../data/slug-aliases.json';

import { searchCatalog } from '$lib/server/search-catalog';
import { availability } from '$lib/server/availability';
import { tagsFor } from '$lib/server/tags';

/**
 * Per-title detail rows: the AniList/TMDB metadata for each catalogue entry,
 * keyed by slug. The mirrored `discussions` node is the reference's empty
 * `{posts, total}` envelope — this deployment's own threads are merged into it
 * by the route — and `seo` is rebuilt from the title's own fields.
 */
type Detail = { anime: any; resume: any; discussions: { posts: any[]; total: number }; seo: any };

let store: Record<string, Detail> | null = null;
let aliases: Record<string, string> | null = null;
let related: Record<string, any> | null = null;
let cast: Record<string, { characters: any[]; languages: string[] }> | null = null;

function load(): Record<string, Detail> {
	store ??= loadSnapshot<Record<string, Detail>>('anime-detail.json.gz');
	return store;
}

function aliasMap(): Record<string, string> {
	if (!aliases) aliases = slugAliases as Record<string, string>;
	return aliases;
}

/**
 * Only the pages we captured carry a mirrored payload; every other catalogue
 * row is described from its own fields so the title still opens. The synopsis
 * comes from AniList, which is where the mirrored payloads come from.
 */
const STATUS: Record<string, string> = {
	FINISHED: 'Finished',
	RELEASING: 'Releasing',
	'NOT YET RELEASED': 'Not Yet Released',
	CANCELLED: 'Cancelled'
};

const catalogueRow = (id: string): any | null => {
	const rows = searchCatalog().anime;
	return (
		rows.find((a: any) => a.anime_id === id) ??
		rows.find((a: any) => a.anime_id === aliasMap()[id]) ??
		null
	);
};

const mediaCache = new Map<number, any>();

/**
 * Synopses, studios and relation rails for titles we hold no mirrored payload for.
 * They all come from one AniList call: the page used to show a bare shell for any
 * title reached without a capture, most visibly straight off /random.
 */
const anilistMedia = async (anilistId: number): Promise<any> => {
	if (mediaCache.has(anilistId)) return mediaCache.get(anilistId);
	try {
		const res = await fetch('https://graphql.anilist.co', {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({
				query:
					'query($id:Int){Media(id:$id){description(asHtml:true)' +
					' studios{edges{node{id name}}}' +
					' relations{edges{node{id type format season seasonYear' +
					' title{english romaji native} coverImage{color extraLarge large}}}}}}',
				variables: { id: anilistId }
			}),
			signal: AbortSignal.timeout(3000)
		});
		if (!res.ok) return null;
		const body = await res.json();
		const media = body?.data?.Media ?? null;
		mediaCache.set(anilistId, media);
		return media;
	} catch {
		return null;
	}
};

let slugByAnilist: Map<number, string> | null = null;

const slugFor = (anilistId: number): string | null => {
	if (!slugByAnilist) {
		slugByAnilist = new Map();
		for (const row of searchCatalog().anime as any[]) {
			const id = Number(row.anilist_id);
			if (id && row.anime_id) slugByAnilist.set(id, row.anime_id);
		}
	}
	return slugByAnilist.get(anilistId) ?? null;
};

/** The relation entry shape the captured payloads carry, so the rail reads both. */
const relationEntry = (node: any): any => {
	const slug = slugFor(Number(node?.id));
	if (!slug) return null;
	return {
		anime_id: slug,
		cover_image: {
			color: node?.coverImage?.color ?? null,
			extra_large: node?.coverImage?.extraLarge ?? node?.coverImage?.large ?? null,
			large: node?.coverImage?.large ?? node?.coverImage?.extraLarge ?? null
		},
		format: node?.format ?? 'TV',
		season: node?.season ?? null,
		season_year: node?.seasonYear ?? null,
		title: {
			english: node?.title?.english ?? null,
			native: node?.title?.native ?? null,
			romaji: node?.title?.romaji ?? null
		}
	};
};

const synthesise = (id: string, row: any): Detail => {
	const title = {
		english: row.title?.english ?? null,
		native: row.title?.native ?? null,
		romaji: row.title?.romaji ?? null,
		user_preferred: row.title?.english ?? row.title?.romaji ?? row.title?.native ?? id
	};
	const cover = row.cover_image ?? {};
	const minutes = Number(String(row.duration ?? '').replace(/[^0-9]/g, '')) || null;
	const anime = {
		anime_id: row.anime_id,
		anilist_id: row.anilist_id ?? null,
		title,
		type: 'ANIME',
		format: row.format || 'TV',
		status: STATUS[String(row.status ?? '').toUpperCase()] ?? row.status ?? 'Finished',
		description: '',
		start_date: null,
		end_date: null,
		season: row.season ?? null,
		season_year: row.season_year ?? null,
		// AniList leaves `episodes` null for long-runners; the aired count is the honest number.
		episodes_total: row.episodes || (row as any).last_episode || null,
		chapters: null,
		volumes: null,
		duration: minutes,
		country_of_origin: 'JP',
		is_licensed: false,
		source: null,
		hashtag: null,
		trailer: null,
		updated_at: null,
		cover_image: {
			color: cover.color ?? null,
			extra_large: cover.extra_large ?? cover.large ?? null,
			large: cover.large ?? cover.extra_large ?? null,
			medium: cover.medium ?? cover.large ?? null
		},
		banner_image: null,
		genres: row.genres ?? [],
		synonyms: [],
		average_score: row.average_score ?? 0,
		mean_score: row.average_score ?? 0,
		mal_score: null,
		popularity: row.popularity ?? 0,
		trending: 0,
		favourites: 0,
		is_adult: false,
		is_locked: false,
		subbed: row.subbed ?? 0,
		dubbed: row.dubbed ?? 0,
		rating: row.rating ?? null,
		last_episode: null,
		last_episode_aired_at: null,
		last_updated: null,
		tags: tagsFor(row.anilist_id),
		external_links: [],
		rankings: [],
		next_airing_episode: null,
		relations: [],
		characters: [],
		staff: [],
		studios: (row.studios ?? []).map((name: string, i: number) => ({
			id: i + 1,
			is_main: i === 0,
			name
		})),
		recommendation_ids: [],
		score_distribution: {},
		status_distribution: {},
		artworks: [],
		can_watch: availability({ status: row.status, subbed: row.subbed, dubbed: row.dubbed })
			.canWatch,
		can_request: availability({ status: row.status, subbed: row.subbed, dubbed: row.dubbed })
			.canRequest,
		requested: false
	};
	return {
		anime,
		resume: null,
		discussions: { posts: [], total: 0 },
		seo: { title: `${title.user_preferred} — ReAnime` }
	};
};

/**
 * Availability counters come from the capture: how many rows carry subtitles and
 * how many carry a dub. They are kept as captured — a title whose dub exists has to
 * say so, because the watch page offers the dub off this number — and only a missing
 * subtitle count is filled from the episode list. Trending and favourite totals
 * belong to whichever site captured the metadata, not to this deployment.
 */
function sanitise(detail: Detail): Detail {
	const anime = detail.anime ?? {};
	const episodes = Number(anime.episodes_total ?? anime.episodes ?? 0) || 0;
	detail.anime = {
		...anime,
		subbed: Math.max(Number(anime.subbed ?? 0) || 0, episodes),
		dubbed: Math.max(0, Number(anime.dubbed ?? 0) || 0),
		trending: 0,
		favourites: 0
	};
	return detail;
}

export function detailFor(id: string): Detail | null {
	const rows = load();
	const hit = rows[id] ?? rows[aliasMap()[id]];
	if (hit) return sanitise(hit);
	const row = catalogueRow(id);
	return row ? synthesise(id, row) : null;
}

/** Fill a synthesised page from AniList, in place. */
export async function withSynopsis(detail: Detail): Promise<Detail> {
	const anime = detail.anime;
	const anilistId = Number(anime?.anilist_id);
	if (!anilistId) return detail;
	const missing =
		!anime.description || !(anime.studios ?? []).length || !(anime.relations ?? []).length;
	if (!missing) return detail;
	const media = await anilistMedia(anilistId);
	if (!media) return detail;

	if (!anime.description) anime.description = String(media.description ?? '');
	if (!(anime.studios ?? []).length) {
		anime.studios = (media.studios?.edges ?? []).slice(0, 8).map((edge: any, i: number) => ({
			id: Number(edge?.node?.id) || i + 1,
			is_main: i === 0,
			name: String(edge?.node?.name ?? '')
		}));
	}
	if (!(anime.relations ?? []).length) {
		anime.relations = (media.relations?.edges ?? [])
			.map((edge: any) => relationEntry(edge?.node))
			.filter(Boolean)
			.slice(0, 30);
	}
	return detail;
}

export function detailIds(): string[] {
	return Object.keys(load());
}

/** Flat anime object, the shape `GET /api/v1/anime/<id>` returns upstream. */
export function animeFor(id: string): any | null {
	return detailFor(id)?.anime ?? null;
}

/** Cast + recommendations payloads, fetched lazily by the detail tabs. */
export function relatedFor(id: string): { characters: any; recommendations: any } | null {
	related ??= loadSnapshot<Record<string, any>>('anime-related.json.gz');
	return related[id] ?? related[aliasMap()[id]] ?? null;
}

/**
 * The cast tab's payload. `characters.json.gz` covers every title with an
 * AniList id; the older `anime-related` mirror only carries the pages we
 * captured, so it is the fallback rather than the source.
 */
export function charactersFor(id: string): { characters: any[]; languages: string[] } | null {
	cast ??=
		loadSnapshot<Record<string, { characters: any[]; languages: string[] }>>('characters.json.gz');
	const key = aliasMap()[id] ?? id;
	const own = cast[key] ?? cast[id];
	if (own?.characters?.length) return own;
	const mirrored = relatedFor(id)?.characters;
	return mirrored?.characters?.length ? mirrored : (own ?? null);
}
