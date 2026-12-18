import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { detailFor, withSynopsis } from '$lib/server/anime-detail';
import { currentUser } from '$lib/server/store';
import { db } from '$lib/server/db';
import { availability } from '$lib/server/availability';
import { requestState } from '$lib/server/requests';

/** Same data node upstream renders: `{anime, resume, discussions, seo}`. */
export const load: PageServerLoad = async ({ params, cookies }) => {
	const found = detailFor(params.id);
	if (!found) throw error(404, 'Anime not found');
	const detail = await withSynopsis(found);

	const session = currentUser(cookies);
	const progress = session
		? db().progress.find(
				(p) => p.user_id === session.user.id && p.anime_id === detail.anime.anime_id
			)
		: null;

	const flags = availability(detail.anime);
	const requests = requestState(detail.anime.anime_id, session?.user.id);

	return {
		anime: detail.anime,
		flags,
		requests,
		resume: progress ?? null,
		discussions: detail.discussions,
		seo: detail.seo
	};
};
