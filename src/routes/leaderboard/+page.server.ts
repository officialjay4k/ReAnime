import type { PageServerLoad } from './$types';
import { apiJson } from '$lib/server/ssr';

export const load: PageServerLoad = async ({ cookies }) => ({
	rankings: await apiJson(cookies, '/api/v1/leaderboard', {
		podium: [],
		contenders: [],
		top_comments: [],
		top_anime: []
	})
});
