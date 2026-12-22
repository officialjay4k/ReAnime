/**
 * The hero carousel leads with the catalogue's best-known titles.
 *
 * It used to lead with whatever aired next, which on a quiet hour meant a show
 * nobody had heard of at the top of the page. Score decides now: the lead slide
 * is the highest-rated title, ties broken by popularity, so the first thing a
 * visitor sees is the show the catalogue itself ranks first.
 */

export type HeroAnime = {
	anime_id?: string;
	average_score?: number;
	popularity?: number;
	format?: string;
	season_year?: number;
};

/** Rank order for the carousel: rating first, then how many people track it. */
export function topHero<T extends HeroAnime>(rows: T[] | null | undefined, size = 12): T[] {
	const seen = new Set<string>();
	const unique: { row: T; at: number }[] = [];

	(rows ?? []).forEach((row) => {
		const id = String(row?.anime_id ?? '');
		if (!id || seen.has(id)) return;
		seen.add(id);
		unique.push({ row, at: unique.length });
	});

	const rank = (row: T) => Number(row?.average_score ?? 0) * 1e6 + Number(row?.popularity ?? 0);

	return unique
		.sort((a, b) => rank(b.row) - rank(a.row) || a.at - b.at)
		.slice(0, size)
		.map((entry) => entry.row);
}

export type ScheduleEpisode = {
	anime_id?: string;
	title?: Record<string, string> | string;
	cover_image?: Record<string, string>;
	banner_image?: string | null;
	clearart?: string | null;
	description?: string;
	average_score?: number;
	format?: string;
	season_year?: number;
	genres?: string[];
	episode_number?: number;
	episode_date?: string;
};

export type ScheduleDay = { date?: string; episodes?: ScheduleEpisode[] };
