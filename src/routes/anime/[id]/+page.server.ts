import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { detailFor, withSynopsis } from '$lib/server/anime-detail';
import { resolveAnime } from '$lib/server/anime-resolve';
import { canonicalSlug } from '$lib/server/slugs';
import { currentUser, episodesFor } from '$lib/server/store';
import { db } from '$lib/server/db';
import { availability } from '$lib/server/availability';
import { requestState } from '$lib/server/requests';

const sparse = (anime: any): boolean => !anime?.description || !(anime?.relations?.length ?? 0);

/**
 * Same data node upstream renders: `{anime, resume, discussions, seo}`.
 *
 * Mirrored payloads are served as captured. A catalogue row the mirror never
 * reached is replaced by its AniList record, which carries the synopsis, cast,
 * relations and recommendation ids the preview page needs.
 */
export const load: PageServerLoad = async ({ params, cookies, url }) => {
	const canonical = canonicalSlug(params.id);
	if (!canonical) throw error(404, 'Anime not found');
	// Legacy mirror ids move to the id the original site serves, keeping the query.
	if (canonical !== params.id) throw redirect(308, `/anime/${canonical}${url.search}`);

	const mirrored = detailFor(params.id);
	let detail = mirrored ? await withSynopsis(mirrored) : null;

	if (mirrored && sparse(mirrored.anime)) {
		const rich = await resolveAnime(params.id, Number(mirrored.anime.anilist_id) || undefined);
		if (rich) {
			rich.anime_id = mirrored.anime.anime_id;
			rich.subbed = mirrored.anime.subbed;
			rich.dubbed = mirrored.anime.dubbed;
			rich.rating = mirrored.anime.rating ?? rich.rating;
			const flags = availability(rich);
			rich.can_watch = flags.canWatch;
			rich.can_request = flags.canRequest;
			detail = {
				anime: rich,
				resume: null,
				discussions: mirrored.discussions ?? [],
				seo: { title: `${rich.title?.user_preferred ?? params.id} — ReAnime` }
			};
		}
	} else if (!detail) {
		const rich = await resolveAnime(params.id);
		detail = rich
			? {
					anime: rich,
					resume: null,
					discussions: [],
					seo: { title: `${rich.title?.user_preferred ?? params.id} — ReAnime` }
				}
			: null;
	}

	if (!detail) throw error(404, 'Anime not found');

	const session = currentUser(cookies);
	const progress = session
		? db().progress.find(
				(p) => p.user_id === session.user.id && p.anime_id === detail.anime.anime_id
			)
		: null;

	const flags = availability(detail.anime);
	const requests = requestState(detail.anime.anime_id, session?.user.id);

	// A mirrored record for a long-running show carries `episodes_total: 0` and no
	// episode array, so the panel read "Episodes N/A" while the episode snapshot held
	// hundreds of rows. Count from the source the watch page lists from.
	const episodes = episodesFor(detail.anime);
	if (episodes.length > Number(detail.anime.episodes_total ?? 0)) {
		detail.anime.episodes_total = episodes.length;
	}

	return {
		anime: detail.anime,
		episodes,
		flags,
		requests,
		resume: progress ?? null,
		discussions: detail.discussions,
		seo: detail.seo
	};
};
