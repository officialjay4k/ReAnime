import type { PageServerLoad } from './$types';
import { apiJson } from '$lib/server/ssr';
import { spotlightHero } from '$lib/hero';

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
export const load: PageServerLoad = async ({ cookies }) => {
	const bundle = await apiJson<Bundle>(cookies, '/api/v1/home', empty);
	return {
		// The carousel draws on every rail the page already holds and leads with the
		// most-tracked title; the rails below it keep their own order.
		hero: spotlightHero([bundle.trending, bundle.new_on_site, bundle.latest_aired]),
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
};
