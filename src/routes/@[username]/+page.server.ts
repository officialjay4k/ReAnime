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
					average_score: a.average_score,
					// The card cannot rebuild artwork from anything else.
					cover_image: a.cover_image
				}
			};
		})
	};
}

const PROFILE_CACHE_MS = 30_000;
const profileCache = new Map<string, { at: number; data: any }>();

export const load: PageServerLoad = async ({ params, cookies, setHeaders }) => {
	const name = encodeURIComponent(params.username);
	const cacheKey = `${name}:${cookies.get('project_r_token') ?? 'anon'}`;
	const hit = profileCache.get(cacheKey);
	if (hit && Date.now() - hit.at < PROFILE_CACHE_MS) {
		setHeaders({
			'cache-control': cookies.get('project_r_token')
				? 'private, max-age=15'
				: 'public, max-age=30, s-maxage=60, stale-while-revalidate=300',
			'cdn-cache-control': cookies.get('project_r_token')
				? 'private, max-age=15'
				: 'public, s-maxage=60, stale-while-revalidate=300',
			'cloudflare-cdn-cache-control': cookies.get('project_r_token')
				? 'private, max-age=15'
				: 'public, s-maxage=60, stale-while-revalidate=300'
		});
		return hit.data;
	}
	const [profile, statsPublic, watchlist] = await Promise.all([
		apiJson<any>(cookies, `/api/v1/public/${name}/profile`, null),
		apiJson<any>(cookies, `/api/v1/public/${name}/stats`, null),
		apiJson<any>(cookies, `/api/v1/public/${name}/watchlist?limit=500`, null)
	]);
	if (!profile) throw error(404, 'No such user');
	const xpPublic = profile?.xp
		? {
				level: profile.xp.level,
				xpIntoLevel: profile.xp.into,
				xpLevelCost: profile.xp.need,
				maxLevel: profile.xp.maxLevel
			}
		: null;
	const data = {
		...profile,
		xpPublic,
		statsPublic,
		watchlist: slimWatchlist(watchlist),
		watchlistPrivate: watchlist === null
	};
	profileCache.set(cacheKey, { at: Date.now(), data });
	setHeaders({
		'cache-control': cookies.get('project_r_token')
			? 'private, max-age=15'
			: 'public, max-age=30, s-maxage=60, stale-while-revalidate=300',
		'cdn-cache-control': cookies.get('project_r_token')
			? 'private, max-age=15'
			: 'public, s-maxage=60, stale-while-revalidate=300',
		'cloudflare-cdn-cache-control': cookies.get('project_r_token')
			? 'private, max-age=15'
			: 'public, s-maxage=60, stale-while-revalidate=300'
	});
	return data;
};
