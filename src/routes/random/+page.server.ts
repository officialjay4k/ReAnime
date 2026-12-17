import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { search } from '$lib/server/store';

/**
 * "Random" sends the browser to a real detail page so the URL, the resume rail
 * and the share metadata all behave like any other anime visit.
 */
export const load: PageServerLoad = async () => {
const pool = search('', { sort: 'popularity' });
if (!pool.length) throw redirect(302, '/search');
const pick = pool[Math.floor(Math.random() * Math.min(pool.length, 400))];
throw redirect(302, `/anime/${pick.anime_id}`);
};
