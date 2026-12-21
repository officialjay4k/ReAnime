import type { PageServerLoad } from './$types';
import { search } from '$lib/server/store';

/**
 * The reference answers /random with its own page and rolls a die in the client
 * before navigating, so the URL keeps 200 and the shell paints immediately.
 */
export const load: PageServerLoad = async () => {
	const pool = search('', { sort: 'popularity' });
	if (!pool.length) return { slug: null as string | null };
	const pick = pool[Math.floor(Math.random() * Math.min(pool.length, 400))];
	return { slug: pick.anime_id as string };
};
