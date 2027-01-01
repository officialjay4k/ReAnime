import type { PageServerLoad } from './$types';
import { apiJson } from '$lib/server/ssr';
import { topHero } from '$lib/hero';
import { v1HeroSlides } from '$lib/server/v1/hero';

type Bundle = {
	latest_aired: any[];
	latest_aired_cursor: string | null;
	new_on_site: any[];
	new_on_site_cursor: string | null;
	upcoming: any[];
	upcoming_cursor: string | null;
	trending: any[];
	posts: any[];
	schedule: any[];
	watching: any[];
	notice: any;
};

const empty: Bundle = {
	latest_aired: [],
	latest_aired_cursor: null,
	new_on_site: [],
	new_on_site_cursor: null,
	upcoming: [],
	upcoming_cursor: null,
	trending: [],
	posts: [],
	schedule: [],
	watching: [],
	notice: null
};

/**
 * One call for the whole page. The endpoint builds every rail from the document
 * the request already holds; asking for eight used to mean eight chances to wait
 * on the same store.
 */
const HOME_CACHE_MS = 30_000;
const homeCache = new Map<string, { at: number; data: any }>();

export const load: PageServerLoad = async ({ cookies }) => {
	const token = cookies.get('project_r_token');
	// Never cache a signed-in home: Continue Watching must reflect the episode the
	// viewer just left, even if they return within the cache window.
	const cacheKey = token ? '' : 'anon';
	const hit = cacheKey ? homeCache.get(cacheKey) : undefined;
	if (hit && Date.now() - hit.at < HOME_CACHE_MS) return hit.data;
	const bundle = await apiJson<Bundle>(cookies, '/api/v1/home', empty);
	// The carousel is the v1 carousel: 4kun.top's own pull, in its own order, joined
	// to the catalogue so every slide can link. When that pull does not answer, the
	// page falls back to the rail it has always used.
	const pulled = await v1HeroSlides(bundle.trending ?? []);
	const data = {
		hero: pulled.length ? pulled : topHero(bundle.trending ?? []),
		homeData: {
			latest_aired: bundle.latest_aired,
			latest_aired_cursor: bundle.latest_aired_cursor,
			new_on_site: bundle.new_on_site,
			new_on_site_cursor: bundle.new_on_site_cursor,
			trending: bundle.trending,
			upcoming: bundle.upcoming,
			upcoming_cursor: bundle.upcoming_cursor
		},
		watching: bundle.watching,
		posts: bundle.posts,
		schedule: bundle.schedule,
		notice: bundle.notice
	};
	if (cacheKey) homeCache.set(cacheKey, { at: Date.now(), data });
	return data;
};
