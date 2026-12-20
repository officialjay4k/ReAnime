import type { PageLoad } from './$types';
import { browser } from '$app/environment';
import { cachedGet } from '$lib/localcache';

type Row = { data: any[]; next_cursor: string | null; has_more: boolean };

const get = async <T>(fetch: typeof globalThis.fetch, path: string, fallback: T): Promise<T> => {
	try {
		const res = await fetch(path);
		if (!res.ok) return fallback;
		return (await res.json()) as T;
	} catch {
		return fallback;
	}
};

// Public rails are identical for every visitor and only move when an episode airs,
// so a returning browser can paint them from storage before the network answers.
const getCached = <T>(
	fetch: typeof globalThis.fetch,
	path: string,
	fallback: T,
	maxAge = 60_000
) => {
	if (!browser) return get(fetch, path, fallback);
	return cachedGet(path, () => get(fetch, path, fallback), maxAge);
};

const empty: Row = { data: [], next_cursor: null, has_more: false };

export const load: PageLoad = async ({ fetch, parent }) => {
	const { user, features } = await parent();
	// Continue-watching is per account, so asking for it signed out only earns a 401.
	const continueRail = user
		? get<{ data: any[] }>(fetch, '/api/v1/watch/continue?limit=10', { data: [] })
		: Promise.resolve({ data: [] });
	const [latest, fresh, upcoming, trending, posts, schedule, watching, site] = await Promise.all([
		getCached<Row>(fetch, '/api/v1/home/latest-aired?limit=12', empty, 120_000),
		getCached<Row>(fetch, '/api/v1/home/new-on-site?limit=12', empty, 120_000),
		getCached<Row>(fetch, '/api/v1/home/upcoming?limit=12', empty, 300_000),
		getCached<{ data: any[] }>(fetch, '/api/v1/top/anime?period=today&limit=10', { data: [] }),
		get<{ posts: any[] }>(fetch, '/api/v1/community/top-posts?limit=5', { posts: [] }),
		getCached<{ schedule: any[] }>(
			fetch,
			'/api/v1/schedule?tz=UTC&week=0&slim=1&lean=1',
			{ schedule: [] },
			300_000
		),
		continueRail,
		get<{ notice: any }>(fetch, '/api/v1/site', { notice: null })
	]);

	return {
		homeData: {
			latest_aired: latest.data,
			latest_aired_cursor: latest.next_cursor,
			new_on_site: fresh.data,
			new_on_site_cursor: fresh.next_cursor,
			trending: trending.data,
			upcoming: upcoming.data,
			upcoming_cursor: upcoming.next_cursor
		},
		features,
		hero: trending.data,
		watching: watching.data,
		posts: posts.posts,
		schedule: schedule.schedule,
		notice: site.notice
	};
};
