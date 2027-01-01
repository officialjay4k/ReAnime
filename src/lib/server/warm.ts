import { animeFor } from './anime-detail';
import { pinKey, readPin, writePin } from './resolve-cache';
import { episodesFor, resolveAnime } from './store';
import { resolvePlayback } from './streams';

/** Warm the episodes on either side of the one being watched. */
export async function warmNeighbours(
	animeId: string,
	episode: number | string
): Promise<void> {
	const anime = resolveAnime(animeId) ?? animeFor(animeId);
	const anilist = (anime as { anilist_id?: number | string })?.anilist_id;
	if (!anilist) return;
	const number = Number(episode);
	if (!Number.isFinite(number)) return;
	const { v1Flix } = await import('./v1/flix');
	await Promise.all([
		v1Flix(anilist, number + 1, 2_500).catch(() => []),
		number > 1 ? v1Flix(anilist, number - 1, 2_500).catch(() => []) : Promise.resolve([])
	]);
}

/**
 * Resolve an episode before anyone asks for it.
 *
 * The first viewer of a title pays its providers' scrape — three to twelve seconds
 * that no request-time work can hide. A detail page is the step before the player,
 * so that page is where the answer is computed: by the time the viewer clicks
 * through, the watch page reads a pin instead of a scrape.
 *
 * An existing pin is left alone; the check is one edge lookup, so warming a
 * popular title twice costs nothing.
 */
export async function warmEpisode(
	animeId: string,
	episode: number | string,
	langs: readonly ('sub' | 'dub')[] = ['sub', 'dub']
): Promise<void> {
	const anime = resolveAnime(animeId) ?? animeFor(animeId);
	if (!anime) return;
	const anilist = (anime as { anilist_id?: number | string }).anilist_id;
	if (!anilist) return;
	const rows = episodesFor(anime as never) as { number: number; dub?: boolean }[];
	const row = rows.find((entry) => Number(entry.number) === Number(episode));
	const dubOffered = Boolean(row?.dub) || Number((anime as { dubbed?: number }).dubbed ?? 0) > 0;
	for (const lang of langs) {
		if (lang === 'dub' && !dubOffered) continue;
		const key = pinKey(String(animeId), episode, lang);
		if (await readPin(key)) continue;
		const playback = await resolvePlayback(String(animeId), anilist, episode, lang, {
			fast: true
		});
		if (!playback.servers.length) continue;
		await writePin(key, {
			servers: playback.servers,
			provider: playback.provider ?? null,
			at: Date.now()
		});
	}
}
