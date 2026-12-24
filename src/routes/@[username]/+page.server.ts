import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { apiJson } from '$lib/server/ssr';

/**
 * The profile is assembled on the server and shipped in the SSR payload: the
 * whole watchlist (all rows), its counts, the XP, the stats and the cosmetics
 * arrive together, so the browser makes no data request after hydration and the
 * category tabs only filter local state.
 */

/** Only the fields the profile cards render; the full AniList row made the
 *  SSR payload megabytes and delayed first paint. */
function slimWatchlist(w: any) {
	if (!w?.data) return w;
	return {
		...w,
		data: w.data.map((row: any) => {
			const a = row.anime ?? row;
			return {
				...row,
				anime: {
					anime_id: a.anime_id,
					title: a.title,
					episodes: a.episodes,
					average_score: a.average_score
				}
			};
		})
	};
}

export const load: PageServerLoad = async ({ params, cookies }) => {
	const name = encodeURIComponent(params.username);
	const [profile, xpPublic, statsPublic, watchlist] = await Promise.all([
		apiJson<any>(cookies, `/api/v1/public/${name}/profile`, null),
		apiJson<any>(cookies, `/api/v1/public/${name}/xp`, null),
		apiJson<any>(cookies, `/api/v1/public/${name}/stats`, null),
		apiJson<any>(cookies, `/api/v1/public/${name}/watchlist?limit=500`, null)
	]);
	if (!profile) throw error(404, 'No such user');
	return {
		...profile,
		xpPublic,
		statsPublic,
		watchlist: slimWatchlist(watchlist),
		watchlistPrivate: watchlist === null
	};
};
