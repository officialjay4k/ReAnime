/**
 * The hero carousel leads with the catalogue's most-tracked title.
 *
 * It used to lead with whatever aired next, and then with the highest-rated
 * title, which both put a show on screen that the reference site never leads
 * with. The reference leads with ONE PIECE — the title the catalogue tracks
 * most — and reads on through its other big names, so popularity decides the
 * order here and rating only breaks a tie.
 */

export type HeroAnime = {
	anime_id?: string;
	average_score?: number;
	popularity?: number;
	format?: string;
	season_year?: number;
};

/** Rank order for the carousel: how many people track it, then its rating. */
function rankOf(row: HeroAnime): number {
	return Number(row?.popularity ?? 0) * 1e3 + Number(row?.average_score ?? 0);
}

/** One slide per anime, in rank order, across every rail the home page holds. */
export function spotlightHero<T extends HeroAnime>(
	rails: (T[] | null | undefined)[],
	size = 12
): T[] {
	const seen = new Set<string>();
	const unique: { row: T; at: number }[] = [];

	for (const rail of rails) {
		for (const row of rail ?? []) {
			const id = String(row?.anime_id ?? '');
			if (!id || seen.has(id)) continue;
			seen.add(id);
			unique.push({ row, at: unique.length });
		}
	}

	return unique
		.sort((a, b) => rankOf(b.row) - rankOf(a.row) || a.at - b.at)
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
