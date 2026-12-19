import episodesData from '../../../data/episodes.json';
import { catalog, type Anime } from './store';

type Episode = {
	episode_number: number;
	episodeId?: string;
	title?: string;
	thumbnail?: string;
	aired?: string;
	playable?: boolean;
	dubbed?: boolean;
	subbed?: boolean;
	duration?: number;
	description?: string;
};

const episodeIndex = episodesData as unknown as Record<string, Episode[]>;
export const animeEpisodes = (animeId: string): Episode[] => episodeIndex[animeId] ?? [];

const airedAt = (anime: Anime): string => {
	const aired = animeEpisodes(anime.anime_id)
		.map((e) => e.aired)
		.filter(Boolean) as string[];
	if (!aired.length) return typeof anime.next_airing === 'string' ? anime.next_airing : '';
	return aired.reduce((a, b) => (a > b ? a : b));
};

const latestEpisode = (anime: Anime): Episode | null => {
	const list = animeEpisodes(anime.anime_id).filter((e) => e.aired);
	if (!list.length) return null;
	return list.reduce((a, b) => (String(a.aired) > String(b.aired) ? a : b));
};

export const baseItem = (anime: Anime) => ({
	anime_id: anime.anime_id,
	anilist_id: anime.anilist_id,
	title: anime.title,
	cover_image: anime.cover_image,
	clearart: anime.clearart || '',
	format: anime.format,
	status: anime.status,
	genres: anime.genres,
	season: anime.season,
	season_year: anime.season_year,
	episodes: anime.episodes,
	duration: anime.duration,
	// Captured availability: subtitled rows and rows that carry a dub.
	subbed: anime.subbed || anime.episodes || 0,
	dubbed: anime.dubbed || 0,
	average_score: anime.average_score,
	mal_score: anime.mal_score,
	popularity: anime.popularity,
	rating: anime.rating,
	can_watch: anime.can_watch,
	can_request: anime.can_request
});

export const latestAiredItem = (anime: Anime) => {
	const last = latestEpisode(anime);
	return {
		anime,
		episode: last
			? {
					episode_number: last.episode_number,
					title: last.title ?? '',
					thumbnail: last.thumbnail ?? '',
					aired: last.aired ?? '',
					playable: last.playable !== false
				}
			: null
	} as {
		anime: Anime;
		episode: {
			episode_number: number;
			title: string;
			thumbnail: string;
			aired: string;
			playable: boolean;
		} | null;
	};
};

export const newOnSitePayload = (anime: Anime) => {
	const { anilist_id: _drop, ...rest } = baseItem(anime);
	return rest;
};

export const upcomingPayload = (anime: Anime) => {
	const { duration: _drop, ...rest } = baseItem(anime);
	return {
		...rest,
		next_airing_episode: typeof anime.next_airing === 'string' ? anime.next_airing : null
	};
};

const paginate = <T>(
	list: T[],
	cursor: string | null,
	limit: number,
	keyOf: (item: T) => string
) => {
	let start = 0;
	if (cursor) {
		const at = list.findIndex((item) => keyOf(item) === cursor);
		start = at >= 0 ? at + 1 : 0;
	}
	const data = list.slice(start, start + limit);
	const last = data[data.length - 1];
	return {
		data,
		has_more: start + data.length < list.length,
		next_cursor: last ? keyOf(last) : null
	};
};

const latestList = () =>
	catalog()
		.anime.filter((a: Anime) => latestEpisode(a))
		.sort((a: Anime, b: Anime) => airedAt(b).localeCompare(airedAt(a)));

/**
 * Start of the season a row belongs to, in ms. The catalogue only carries
 * `season` + `season_year`, so the four boundaries are derived from the
 * calendar; a row with no season is not a "new" title.
 */
const SEASON_MONTH: Record<string, number> = { WINTER: 0, SPRING: 3, SUMMER: 6, FALL: 9 };

const seasonStart = (anime: Anime): number => {
	const year = Number(anime.season_year ?? 0);
	const month = SEASON_MONTH[String(anime.season ?? '').toUpperCase()];
	if (!year || month === undefined) return 0;
	return Date.UTC(year, month, 1);
};

/**
 * "New on site" is recency of release, not catalogue order: the original's own
 * feed is ordered by the row's internal insert id, which is why it showed
 * 1975 OVAs. Rank by the season that has already started, newest first,
 * popularity breaking ties inside a season.
 */
const newList = () => {
	const now = Date.now();
	return catalog()
		.anime.filter((a: Anime) => {
			const start = seasonStart(a);
			return start > 0 && start <= now && Number(a.episodes ?? 0) > 0;
		})
		.sort((a: Anime, b: Anime) => seasonStart(b) - seasonStart(a) || b.popularity - a.popularity);
};

const upcomingList = () =>
	catalog()
		.anime.filter((a: Anime) => a.status !== 'Finished' && a.status !== 'Releasing')
		.sort((a: Anime, b: Anime) =>
			String(a.next_airing ?? '9999').localeCompare(String(b.next_airing ?? '9999'))
		);

export const homeLatestAired = (limit = 12, lang = 'all', cursor?: string | null) => {
	const list = latestList().filter((a) =>
		lang === 'dub' ? a.dubbed > 0 : lang === 'sub' ? a.subbed > 0 : true
	);
	return paginate(list, cursor ?? null, limit, (a) => airedAt(a));
};

export const homeNewOnSite = (limit = 12, cursor?: string | null) =>
	paginate(newList(), cursor ?? null, limit, (a) => a.anime_id);

export const homeUpcoming = (limit = 12, cursor?: string | null) =>
	paginate(
		upcomingList(),
		cursor ?? null,
		limit,
		(a) => `${String(a.next_airing ?? '')}|${a.anime_id}`
	);
