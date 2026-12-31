/**
 * Every linked title must open with real information, including rows the
 * mirror never captured. Those are resolved from AniList once and cached on
 * disk so later visits cost nothing upstream.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dataDir } from '$lib/server/db';
import { availability } from '$lib/server/availability';
import { byId } from '$lib/server/store';
import { searchCatalog } from '$lib/server/search-catalog';

const ENDPOINT = 'https://graphql.anilist.co';

const QUERY = `query($id:Int,$search:String,$status:[MediaStatus]){
  Media(id:$id, search:$search, type:ANIME, status_in:$status){
    id idMal title{romaji english native} description(asHtml:true)
    coverImage{extraLarge large medium color} bannerImage
    format status season seasonYear episodes duration genres averageScore popularity
    tags{id name description category rank isGeneralSpoiler isMediaSpoiler isAdult}
    studios(isMain:true){nodes{name}}
    startDate{year month day} endDate{year month day}
    trailer{id site} isAdult synonyms
    nextAiringEpisode{episode airingAt}
    externalLinks{id url site type}
    relations{edges{relationType node{id format seasonYear title{romaji english native} coverImage{extraLarge large medium color}}}}
    characters(perPage:14,sort:[ROLE,RELEVANCE]){edges{role node{id name{full native} image{large}} voiceActors(language:JAPANESE){id name{full native} image{large}}}}
    staff(perPage:10){edges{role node{id name{full}}}}
    recommendations(perPage:12,sort:RATING_DESC){nodes{mediaRecommendation{id format seasonYear title{romaji english native} coverImage{extraLarge large medium color}}}}
  }
}`;

type Cache = Record<string, any>;
type RelatedCache = Record<string, { characters: any; recommendations: any }>;

let cache: Cache | null = null;
let cachePath = '';
let relatedCache: RelatedCache | null = null;
let relatedPath = '';

function loadCache(): Cache {
	if (cache) return cache;
	cachePath = join(dataDir(), 'anime-cache.json');
	let loaded: Cache = {};
	try {
		if (existsSync(cachePath)) loaded = JSON.parse(readFileSync(cachePath, 'utf8'));
	} catch {
		loaded = {};
	}
	cache = loaded;
	return loaded;
}

function loadRelated(): RelatedCache {
	if (relatedCache) return relatedCache;
	relatedPath = join(dataDir(), 'anime-related-cache.json');
	let loaded: RelatedCache = {};
	try {
		if (existsSync(relatedPath)) loaded = JSON.parse(readFileSync(relatedPath, 'utf8'));
	} catch {
		loaded = {};
	}
	relatedCache = loaded;
	return loaded;
}

function write(path: string, value: unknown): void {
	try {
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, JSON.stringify(value));
	} catch {
		/* a read-only filesystem only costs a refetch */
	}
}

const STATUS: Record<string, string> = {
	FINISHED: 'Finished',
	RELEASING: 'Releasing',
	NOT_YET_RELEASED: 'Not Yet Released',
	CANCELLED: 'Cancelled',
	HIATUS: 'Hiatus'
};

/** `one-piece-xamk74` → `one piece`; a bare number is an AniList id. */
export function idToLookup(id: string): { anilistId?: number; search?: string } {
	if (/^\d+$/.test(id)) return { anilistId: Number(id) };
	const parts = id.split('-');
	if (parts.length > 1 && /^[a-z0-9]{6}$/.test(parts[parts.length - 1])) parts.pop();
	const search = parts.join(' ').trim();
	return search ? { search } : {};
}

async function askAniList(variables: Record<string, unknown>): Promise<any | null> {
	try {
		const res = await fetch(ENDPOINT, {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ query: QUERY, variables }),
			signal: AbortSignal.timeout(8000)
		});
		if (!res.ok) return null;
		const body = await res.json();
		return body?.data?.Media ?? null;
	} catch {
		return null;
	}
}

async function fetchMedia(id: string, knownId?: number): Promise<any | null> {
	const lookup = idToLookup(id);
	const anilistId = knownId ?? lookup.anilistId;
	const search = knownId ? undefined : lookup.search;
	if (!anilistId && !search) return null;
	const media = await askAniList({ id: anilistId, search });
	// A slug that names a season nobody has aired yet resolves to that season, and a page with
	// no episodes and no streams is a dead end: the same name with a status filter lands on the
	// season that actually exists.
	if (media?.status === 'NOT_YET_RELEASED' && search) {
		const aired = await askAniList({ search, status: ['FINISHED', 'RELEASING'] });
		if (aired) return aired;
	}
	return media;
}

const relationRow = (edge: any) => {
	const node = edge?.node ?? {};
	const cover = node.coverImage ?? {};
	return {
		anime_id: String(node.id ?? ''),
		cover_image: {
			color: cover.color ?? null,
			extra_large: cover.extraLarge ?? cover.large ?? null,
			large: cover.large ?? cover.extraLarge ?? null,
			medium: cover.medium ?? cover.large ?? null
		},
		format: node.format ?? 'TV',
		relation_type: edge?.relationType ?? 'RELATED',
		season: null,
		season_year: node.seasonYear ?? null,
		title: {
			english: node.title?.english ?? null,
			native: node.title?.native ?? null,
			romaji: node.title?.romaji ?? null,
			user_preferred: node.title?.english ?? node.title?.romaji ?? node.title?.native ?? ''
		}
	};
};

const characterRow = (edge: any) => {
	const node = edge?.node ?? {};
	return {
		id: node.id ?? 0,
		name: node.name?.full ?? '',
		native_name: node.name?.native ?? '',
		image: node.image?.large ?? null,
		role: edge?.role ?? 'SUPPORTING',
		voice_actors: (node.voiceActors ?? []).slice(0, 1).map((va: any) => ({
			id: va.id ?? 0,
			name: va.name?.full ?? '',
			native_name: va.name?.native ?? '',
			image: va.image?.large ?? null,
			language: 'Japanese'
		}))
	};
};

const recommendationRow = (node: any) => {
	const media = node?.mediaRecommendation ?? {};
	const cover = media.coverImage ?? {};
	return {
		id: String(media.id ?? ''),
		anime_id: String(media.id ?? ''),
		title: {
			english: media.title?.english ?? null,
			native: media.title?.native ?? null,
			romaji: media.title?.romaji ?? null,
			user_preferred: media.title?.english ?? media.title?.romaji ?? media.title?.native ?? ''
		},
		cover_image: {
			color: cover.color ?? null,
			extra_large: cover.extraLarge ?? cover.large ?? null,
			large: cover.large ?? cover.extraLarge ?? null,
			medium: cover.medium ?? cover.large ?? null
		},
		format: media.format ?? 'TV',
		season_year: media.seasonYear ?? null
	};
};

function toAnime(media: any, id: string): any {
	const title = {
		english: media.title?.english ?? null,
		native: media.title?.native ?? null,
		romaji: media.title?.romaji ?? null,
		user_preferred: media.title?.english ?? media.title?.romaji ?? media.title?.native ?? id
	};
	const status = STATUS[String(media.status ?? '')] ?? 'Finished';
	// A resolved title can still be one the catalogue captured, so its availability
	// counters come from there rather than from a blank slate.
	const captured = byId(id);
	const flags = availability({
		status,
		subbed: captured?.subbed ?? 0,
		dubbed: captured?.dubbed ?? 0
	});
	return {
		anime_id: id,
		anilist_id: media.id ?? null,
		mal_id: media.idMal ?? null,
		title,
		type: 'ANIME',
		format: media.format ?? 'TV',
		status,
		description: media.description ?? '',
		start_date: media.startDate?.year ? media.startDate : null,
		end_date: media.endDate?.year ? media.endDate : null,
		season: media.season ?? null,
		season_year: media.seasonYear ?? null,
		episodes_total: media.episodes ?? null,
		chapters: null,
		volumes: null,
		duration: media.duration ?? null,
		country_of_origin: 'JP',
		is_licensed: false,
		source: null,
		hashtag: null,
		trailer: media.trailer ?? null,
		updated_at: null,
		cover_image: {
			color: media.coverImage?.color ?? null,
			extra_large: media.coverImage?.extraLarge ?? null,
			large: media.coverImage?.large ?? null,
			medium: media.coverImage?.medium ?? null
		},
		banner_image: media.bannerImage ?? null,
		genres: media.genres ?? [],
		synonyms: media.synonyms ?? [],
		average_score: media.averageScore ?? 0,
		mean_score: media.averageScore ?? 0,
		mal_score: null,
		popularity: media.popularity ?? 0,
		trending: 0,
		favourites: 0,
		is_adult: Boolean(media.isAdult),
		is_locked: false,
		subbed: captured?.subbed ?? 0,
		dubbed: captured?.dubbed ?? 0,
		rating: null,
		last_episode: null,
		last_episode_aired_at: null,
		last_updated: null,
		tags: (media.tags ?? []).map((tag: any) => ({
			id: tag.id,
			name: tag.name,
			description: tag.description ?? '',
			category: tag.category ?? '',
			rank: tag.rank ?? 0,
			is_general_spoiler: Boolean(tag.isGeneralSpoiler),
			is_media_spoiler: Boolean(tag.isMediaSpoiler),
			is_adult: Boolean(tag.isAdult)
		})),
		external_links: (media.externalLinks ?? []).map((link: any) => ({
			id: link.id,
			language: '',
			site: link.site,
			type: link.type,
			url: link.url
		})),
		rankings: [],
		next_airing_episode: media.nextAiringEpisode ?? null,
		relations: (media.relations?.edges ?? []).map(relationRow).filter((r: any) => r.anime_id),
		characters: (media.characters?.edges ?? []).map(characterRow),
		staff: (media.staff?.edges ?? []).map((edge: any, i: number) => ({
			id: edge?.node?.id ?? i,
			is_main: i === 0,
			name: edge?.node?.name?.full ?? '',
			role: edge?.role ?? null
		})),
		studios: (media.studios?.nodes ?? []).map((node: any, i: number) => ({
			id: i + 1,
			is_main: i === 0,
			name: node.name
		})),
		recommendation_ids: (media.recommendations?.nodes ?? [])
			.map((n: any) => String(n?.mediaRecommendation?.id ?? ''))
			.filter(Boolean),
		score_distribution: {},
		status_distribution: {},
		artworks: [],
		can_watch: flags.canWatch,
		can_request: flags.canRequest,
		requested: false
	};
}

/** Resolve a slug or AniList id the mirror never captured. */
const SEASONAL = /(?:^|[-\s])(?:\d+(?:st|nd|rd|th)|season\s*\d+|final season)/i;

/** Fetch just the trailer, even for catalogue rows whose cached copy has none. */

/** Pick an official trailer, not an AI re-upload or an AMV. */
function bestYouTubeTrailer(html: string, title: string): string | null {
	const official =
		/(crunchyroll|netflix|aniplex|muse asia|ani-one|viz media|toei animation|official)/i;
	const bad =
		/(ai |ai-generated|ai generated|fan made|fan-made|amv|edit|capcut|reaction|shorts|clip)/i;
	const candidates: { id: string; score: number }[] = [];
	for (const block of html.split('"videoRenderer":').slice(1)) {
		const id = block.match(/"videoId":"([A-Za-z0-9_-]{11})"/)?.[1];
		if (!id) continue;
		const text =
			(block.match(/"title":\{"runs":\[\{"text":"([^"]+)"/)?.[1] ?? '') +
			' ' +
			(block.match(/"ownerText":\{"runs":\[\{"text":"([^"]+)"/)?.[1] ?? '');
		let score = 0;
		if (/crunchyroll/i.test(text)) score += 14;
		else if (/ani-one|muse asia|aniplex/i.test(text)) score += 12;
		else if (/netflix/i.test(text)) score += 4;
		else if (official.test(text)) score += 8;
		if (/trailer|teaser|pv|preview|official/i.test(text)) score += 5;
		if (bad.test(text)) score -= 20;
		if (title && text.toLowerCase().includes(title.toLowerCase().split(' ').slice(0, 2).join(' ')))
			score += 2;
		candidates.push({ id, score });
	}
	candidates.sort((a, b) => b.score - a.score);
	return candidates[0]?.id ?? null;
}

const trailerCache = new Map<string, { id: string; site: string } | null>();

export async function trailerFor(
	id: string,
	knownId?: number,
	title?: string
): Promise<{ id: string; site: string } | null> {
	const cacheKey = `v4:${id}`;
	if (trailerCache.has(cacheKey)) return trailerCache.get(cacheKey) ?? null;
	const lookup = idToLookup(id);
	const media = await askAniList({
		id: knownId ?? lookup.anilistId,
		search: knownId ? undefined : lookup.search
	});
	const trailer = media?.trailer;
	if (trailer?.id) {
		const found = { id: String(trailer.id), site: String(trailer.site ?? 'youtube') };
		trailerCache.set(cacheKey, found);
		return found;
	}
	try {
		const query = `${title || lookup.search || id.replace(/-[a-z0-9]{6}$/, '').replace(/-/g, ' ')} anime trailer`;
		const res = await fetch(
			`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
			{ headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) }
		);
		if (res.ok) {
			const html = await res.text();
			const video = bestYouTubeTrailer(html, title || lookup.search || id);
			if (video) {
				const found = { id: video, site: 'youtube' };
				trailerCache.set(cacheKey, found);
				return found;
			}
		}
	} catch {}
	trailerCache.set(cacheKey, null);
	return null;
}

export async function resolveAnime(id: string, knownId?: number): Promise<any | null> {
	const store = loadCache();
	// A plain slug that once landed on a season nobody had aired yet is worth asking again:
	// the search now falls back to the season that exists. A slug that names its season is
	// taken at its word.
	const seasonal = SEASONAL.test(idToLookup(id).search ?? '');
	if (store[id] && !(store[id].status === 'Not yet aired' && !seasonal)) return store[id];
	const media = await fetchMedia(id, knownId);
	if (!media) return null;
	const anime = toAnime(media, id);
	store[id] = anime;
	write(join(dataDir(), 'anime-cache.json'), store);
	const related = loadRelated();
	const entry = {
		characters: { success: true, characters: anime.characters },
		recommendations: {
			recommendations: (media.recommendations?.nodes ?? []).map(recommendationRow)
		}
	};
	related[id] = entry;
	if (resolvedRelated.size >= RESOLVED_LIMIT) {
		const oldest = resolvedRelated.keys().next().value;
		if (oldest) resolvedRelated.delete(oldest);
	}
	resolvedRelated.set(id, entry);
	write(join(dataDir(), 'anime-related-cache.json'), related);
	return anime;
}

/**
 * A title the mirror already holds under this exact id. Search hands out ids the
 * catalogue does not carry, and slug matching would answer with a different
 * season of the same show, so callers that only need a name and a poster read the
 * cache by id first.
 */
export function cachedAnime(id: string): any | null {
	return loadCache()[id] ?? null;
}

/**
 * Titles resolved in this isolate. The cache files below are the durable copy, but a
 * Worker deployment has no writable disk: without this, the resolve that just paid for
 * AniList data hands it to a file write that does nothing and the caller reads back
 * nothing, so a cast looks genuinely empty.
 */
const resolvedRelated = new Map<string, RelatedCache[string]>();
const RESOLVED_LIMIT = 200;

/** Cast and recommendations for a title the mirror never captured. */
export function remoteRelated(id: string): RelatedCache[string] | null {
	return loadRelated()[id] ?? resolvedRelated.get(id) ?? null;
}

const KITSU = 'https://kitsu.io/api/edge';

const normalizeTitle = (value: string): string =>
	value
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

async function kitsuJSON(path: string, ms: number): Promise<any | null> {
	try {
		const res = await fetch(`${KITSU}${path}`, {
			headers: { accept: 'application/vnd.api+json' },
			signal: AbortSignal.timeout(ms)
		});
		if (!res.ok) return null;
		return await res.json();
	} catch {
		return null;
	}
}

/**
 * The Kitsu entry whose titles name this slug exactly. Loose matching would put one
 * season's cast on another's page, which is worse than an empty tab.
 */
async function kitsuIdFor(id: string): Promise<string | null> {
	const search = idToLookup(id).search;
	if (!search) return null;
	const want = normalizeTitle(search);
	const body = await kitsuJSON(
		`/anime?filter[text]=${encodeURIComponent(search)}&page[limit]=6&fields[anime]=slug,canonicalTitle,titles`,
		3500
	);
	for (const node of body?.data ?? []) {
		const attributes = node?.attributes ?? {};
		const variants: string[] = [
			attributes.canonicalTitle,
			...Object.values(attributes.titles ?? {})
		].filter(Boolean) as string[];
		if (variants.some((variant) => normalizeTitle(variant) === want)) return String(node.id);
	}
	return null;
}

const kitsuCast = new Map<string, { characters: any[]; languages: string[] }>();
const KITSU_CAST_LIMIT = 120;

/** Characters for the isolate's use only; the durable copy is the shipped blob. */
function rememberCast(id: string, cast: { characters: any[]; languages: string[] }): void {
	if (kitsuCast.size >= KITSU_CAST_LIMIT) {
		const oldest = kitsuCast.keys().next().value;
		if (oldest) kitsuCast.delete(oldest);
	}
	kitsuCast.set(id, cast);
}

/**
 * Cast for a title neither the mirror nor a resolve covers. AniList is the usual
 * source, but its edge blocks this deployment (403), so Jikan answers first
 * (full cast with actors), then Kitsu (names and art, no actors).
 * Kitsu's castings endpoint answers 500, so rows arrive without voice actors and
 * the page renders them character-only rather than inventing an actor.
 */
async function malIdFor(id: string): Promise<number | null> {
	const row: any = byId(id) ?? searchCatalog().anime.find((a) => a.anime_id === id);
	const mal = Number(row?.mal_id ?? 0);
	return mal > 0 ? mal : null;
}

/**
 * Jikan (MyAnimeList) cast: character art plus voice actors per language.
 * AniList's edge blocks this deployment and Kitsu sometimes cannot match a
 * title at all (or answers without actors), so Jikan fills the gap before
 * the Kitsu fallback. Results land in the same per-isolate memo as Kitsu casts.
 */
async function jikanCast(
	id: string
): Promise<{ characters: any[]; languages: string[] } | null> {
	const mal = await malIdFor(id);
	if (!mal) return null;
	const res = await fetch(`https://api.jikan.moe/v4/anime/${mal}/characters`, {
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(5000)
	}).catch(() => null);
	if (!res?.ok) return null;
	const body = await res.json().catch(() => null);
	const rows: any[] = body?.data ?? [];
	const characters = rows
		.map((r: any) => ({
			id: Number(r?.character?.mal_id ?? 0) || 0,
			name: String(r?.character?.name ?? ''),
			native_name: '',
			image:
				r?.character?.images?.jpg?.image_url ??
				r?.character?.images?.jpg?.small_image_url ??
				'',
			role:
				String(r?.role ?? '').toLowerCase() === 'main' ? 'MAIN' : 'SUPPORTING',
			favorites: Number(r?.favorites ?? 0) || 0,
			voice_actors: (r?.voice_actors ?? [])
				.map((v: any) => ({
					id: Number(v?.person?.mal_id ?? 0) || 0,
					name: String(v?.person?.name ?? ''),
					image: String(v?.person?.images?.jpg?.image_url ?? ''),
					language: String(v?.language ?? '')
				}))
				.filter((v: any) => v.name && v.language)
		}))
		.filter((c: any) => c.name && c.image);
	if (!characters.length) return null;
	characters.sort(
		(a: any, b: any) =>
			Number(b.role === 'MAIN') - Number(a.role === 'MAIN') || b.favorites - a.favorites
	);
	characters.forEach((c: any) => delete c.favorites);
	const languages = [...new Set(characters.flatMap((c: any) => c.voice_actors.map((v: any) => v.language)))];
	const cast = { characters, languages };
	rememberCast(id, cast);
	return cast;
}

export async function remoteCast(
	id: string
): Promise<{ characters: any[]; languages: string[] } | null> {
	const known = remoteRelated(id)?.characters ?? kitsuCast.get(id) ?? null;
	if (known?.characters?.length) return known;
	const jikan = await jikanCast(id).catch(() => null);
	if (jikan) return jikan;
	const kitsu = await kitsuIdFor(id);
	if (!kitsu) return null;
	const body = await kitsuJSON(`/anime/${kitsu}/characters?include=character&page[limit]=20`, 5000);
	const included = new Map<string, any>((body?.included ?? []).map((node: any) => [node.id, node]));
	const characters = (body?.data ?? [])
		.map((link: any) => {
			const resource = included.get(link?.relationships?.character?.data?.id);
			const attributes = resource?.attributes ?? {};
			return {
				id: Number(resource?.id ?? 0) || 0,
				name: attributes.canonicalName ?? attributes.names?.en ?? '',
				native_name: attributes.names?.ja_jp ?? '',
				image: attributes.image?.original ?? attributes.image?.large ?? '',
				role: String(link?.attributes?.role ?? '').toLowerCase() === 'main' ? 'MAIN' : 'SUPPORTING',
				voice_actors: []
			};
		})
		.filter((character: any) => character.name && character.image);
	if (!characters.length) return null;
	// The reference lists mains first; Kitsu hands them back in its own order.
	characters.sort((a: any, b: any) => Number(b.role === 'MAIN') - Number(a.role === 'MAIN'));
	const cast = { characters, languages: [] };
	rememberCast(id, cast);
	return cast;
}
