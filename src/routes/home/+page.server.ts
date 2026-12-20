import type { PageServerLoad } from './$types';
import { apiJson } from '$lib/server/ssr';

type Row = { data: any[]; next_cursor: string | null; has_more: boolean };

const empty: Row = { data: [], next_cursor: null, has_more: false };

export const load: PageServerLoad = async ({ cookies, parent }) => {
	const { user } = await parent();

	const [latest, fresh, upcoming, trending, posts, schedule, watching, site] = await Promise.all([
		apiJson<Row>(cookies, '/api/v1/home/latest-aired?limit=12', empty),
		apiJson<Row>(cookies, '/api/v1/home/new-on-site?limit=12', empty),
		apiJson<Row>(cookies, '/api/v1/home/upcoming?limit=12', empty),
		apiJson<{ data: any[] }>(cookies, '/api/v1/top/anime?period=today&limit=10', { data: [] }),
		apiJson<{ posts: any[] }>(cookies, '/api/v1/community/top-posts?limit=5', { posts: [] }),
		apiJson<{ schedule: any[] }>(
			cookies,
			'/api/v1/schedule?tz=America/New_York&week=0&slim=1&lean=1',
			{
				schedule: []
			}
		),
		// Continue-watching is per account, so asking for it signed out only earns a 401.
		user
			? apiJson<{ data: any[] }>(cookies, '/api/v1/watch/continue?limit=10', { data: [] })
			: Promise.resolve({ data: [] }),
		apiJson<{ notice: any }>(cookies, '/api/v1/site', { notice: null })
	]);

	return {
		homeData: {
			latest_aired: latest.data,
			latest_aired_cursor: latest.next_cursor,
			new_on_site: fresh.data,
			new_on_site_cursor: fresh.next_cursor,
			// The hero carousel and the top-ten rail are the same list, so it is sent once.
			trending: trending.data,
			upcoming: upcoming.data,
			upcoming_cursor: upcoming.next_cursor
		},
		watching: watching.data,
		posts: posts.posts,
		schedule: schedule.schedule,
		notice: site.notice
	};
};
