/**
 * The hero carousel is the week's airing list, not the popularity list.
 *
 * `/home` used to hand `trending` to the carousel, which is ordered by score, so
 * the same handful of titles led the page on every visit. The schedule already
 * knows what is airing and when, so the carousel is built from that. The lead
 * slide advances on a 45-minute rotation through those airing titles, the cadence
 * the reference shows: it led with ONE PIECE at 12:13 and a different airing
 * title at 12:57.
 */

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

/** An episode that started this long ago still counts as "on now". */
const ON_NOW = 45 * 60 * 1000;

/** How long the lead slide holds before the week's airing list turns over. */
const ROTATION = 45 * 60 * 1000;

/**
 * One slide per anime, soonest airing first, wrapped so the list never runs dry.
 * A title can appear twice in a day (a sub and a dub air a minute apart), so the
 * first airing of each id wins.
 */
export function airingHero(days: ScheduleDay[], size = 12, now = Date.now()): ScheduleEpisode[] {
	const soonest = new Map<string, { at: number; ep: ScheduleEpisode }>();

	for (const day of days) {
		for (const ep of day?.episodes ?? []) {
			const id = ep?.anime_id;
			if (!id || !ep.episode_date) continue;
			const at = Date.parse(ep.episode_date);
			if (Number.isNaN(at)) continue;
			const held = soonest.get(id);
			if (!held || at < held.at) soonest.set(id, { at, ep });
		}
	}

	const ordered = [...soonest.values()].sort((a, b) => a.at - b.at);
	if (ordered.length === 0) return [];
	const start = ordered.findIndex((entry) => entry.at >= now - ON_NOW);
	const from = start === -1 ? 0 : start;
	const onNow = [...ordered.slice(from), ...ordered.slice(0, from)];
	const turn = Math.floor(now / ROTATION) % onNow.length;
	const rotated = [...onNow.slice(turn), ...onNow.slice(0, turn)];
	return rotated.slice(0, size).map((entry) => entry.ep);
}
