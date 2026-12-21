/**
 * The reference's top list is AniList's trending shelf of currently releasing
 * shows: `status: RELEASING` sorted by `TRENDING_DESC`. Its first row and the
 * numbers behind it match what AniList returns for that query, so the front
 * page is fed from the same live shelf instead of a snapshot.
 */
const ENDPOINT = 'https://graphql.anilist.co';

const QUERY = `query($perPage:Int){
  Page(perPage:$perPage){
    media(type:ANIME,status:RELEASING,isAdult:false,sort:TRENDING_DESC){
      id idMal
      title{romaji english native userPreferred}
      description(asHtml:false)
      coverImage{extraLarge large medium color}
      bannerImage format status season seasonYear episodes duration genres
      averageScore popularity trending
    }
  }
}`;

type Media = {
	id: number;
	idMal?: number | null;
	title: { romaji?: string; english?: string; native?: string; userPreferred?: string };
	description?: string | null;
	coverImage?: { extraLarge?: string; large?: string; medium?: string; color?: string | null } | null;
	bannerImage?: string | null;
	format?: string | null;
	status?: string | null;
	season?: string | null;
	seasonYear?: number | null;
	episodes?: number | null;
	duration?: number | null;
	genres?: string[];
	averageScore?: number | null;
	popularity?: number | null;
};

const slugify = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^\w\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-')
		.slice(0, 60);

/** The id shape the detail resolver understands: a slug plus a six-character tail. */
const animeIdFor = (media: Media) =>
	`${slugify(media.title.romaji || media.title.english || media.title.userPreferred || 'anime')}-${media.id
		.toString(36)
		.padStart(6, '0')}`;

const titleFor = (media: Media) => ({
	english: media.title.english ?? '',
	native: media.title.native ?? '',
	romaji: media.title.romaji ?? '',
	user_preferred: media.title.userPreferred ?? media.title.romaji ?? ''
});

const card = (media: Media, rank: number) => ({
	anime_id: animeIdFor(media),
	anilist_id: media.id,
	mal_id: media.idMal ?? 0,
	title: titleFor(media),
	description: (media.description ?? '').replace(/<[^>]+>/g, '').trim(),
	cover_image: {
		color: media.coverImage?.color ?? '#1f2937',
		extra_large: media.coverImage?.extraLarge ?? '',
		large: media.coverImage?.large ?? '',
		medium: media.coverImage?.medium ?? ''
	},
	banner_image: media.bannerImage ?? '',
	clearart: '',
	format: media.format ?? '',
	status: media.status ?? '',
	raw_status: media.status ?? '',
	genres: media.genres ?? [],
	season: media.season ?? '',
	season_year: media.seasonYear ?? 0,
	episodes: media.episodes ?? 0,
	duration: media.duration ? `${media.duration} min` : '',
	// Availability is resolved by the detail and watch pages; a shelf row only
	// knows what AniList knows.
	subbed: 0,
	dubbed: 0,
	average_score: media.averageScore ?? 0,
	popularity: media.popularity ?? 0,
	rating: '',
	can_watch: true,
	can_request: false,
	rank
});

type Cache = { at: number; rows: any[] };

let cache: Cache | null = null;
const TTL = 60_000;
const SIZE = 30;

/**
 * Returns [] when AniList cannot answer and nothing is cached: the page keeps its
 * empty rail rather than painting a frozen list nobody is watching today.
 */
export async function topAnimeLive(limit: number): Promise<any[]> {
	if (cache && Date.now() - cache.at < TTL) return cache.rows.slice(0, limit);
	try {
		const res = await fetch(ENDPOINT, {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ query: QUERY, variables: { perPage: SIZE } }),
			signal: AbortSignal.timeout(5000)
		});
		if (!res.ok) return cache?.rows.slice(0, limit) ?? [];
		const body = await res.json();
		const media: Media[] = body?.data?.Page?.media ?? [];
		if (!media.length) return cache?.rows.slice(0, limit) ?? [];
		const rows = media.map((m, i) => card(m, i + 1));
		cache = { at: Date.now(), rows };
		return rows.slice(0, limit);
	} catch {
		return cache?.rows.slice(0, limit) ?? [];
	}
}
