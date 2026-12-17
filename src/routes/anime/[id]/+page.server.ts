import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { detailFor } from '$lib/server/anime-detail';
import { currentUser } from '$lib/server/store';
import { db } from '$lib/server/db';

/** Same data node upstream renders: `{anime, resume, discussions, seo}`. */
export const load: PageServerLoad = ({ params, cookies }) => {
const detail = detailFor(params.id);
if (!detail) throw error(404, 'Anime not found');

const session = currentUser(cookies);
const progress = session
? db().progress.find((p) => p.user_id === session.user.id && p.anime_id === detail.anime.anime_id)
: null;

return {
anime: detail.anime,
resume: progress ?? null,
discussions: detail.discussions,
seo: detail.seo
};
};
