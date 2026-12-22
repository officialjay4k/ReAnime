/**
 * The hero carousel leads with the catalogue's best-known titles.
 *
 * How many people track a title decides the lead, with the rating as the tie-break.
 * Rating alone is not stable: the catalogue's score for a show drifts by a point
 * between requests, and the lead flipped between two shows on consecutive loads.
 * Popularity is a count that only moves as people add the title, and the id settles
 * an exact tie, so the same catalogue always produces the same first slide.
 */

export type HeroAnime = {
	anime_id?: string;
	average_score?: number;
	popularity?: number;
	format?: string;
	season_year?: number;
};

/** Rank order for the carousel: how many people track a show, then its rating.
 *
 * Rating alone is not stable — the catalogue's score for a title drifts by a point
 * between requests, so the lead flipped between two shows on consecutive loads.
 * Popularity is a count that only moves as people add the title, so it holds still,
 * and the id keeps even an exact tie from depending on the order a page arrived in. */
export function topHero<T extends HeroAnime>(rows: T[] | null | undefined, size = 12): T[] {
	const seen = new Set<string>();
	const unique: { row: T; at: number }[] = [];

	(rows ?? []).forEach((row) => {
		const id = String(row?.anime_id ?? '');
		if (!id || seen.has(id)) return;
		seen.add(id);
		unique.push({ row, at: unique.length });
	});

	const rank = (row: T) => Number(row?.popularity ?? 0) * 1e6 + Number(row?.average_score ?? 0);

	return unique
		.sort(
                        (a, b) =>
                                rank(b.row) - rank(a.row) ||
                                String(a.row.anime_id).localeCompare(String(b.row.anime_id)) ||
                                a.at - b.at
                )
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
