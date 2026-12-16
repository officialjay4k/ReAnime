import type { PageLoad } from './$types';
import type { AnimeCardData } from '$lib/api';

const get = async <T>(fetch: typeof globalThis.fetch, path: string, fallback: T): Promise<T> => {
	try {
		const res = await fetch(path);
		if (!res.ok) return fallback;
		return (await res.json()) as T;
	} catch {
		return fallback;
	}
};

export const load: PageLoad = async ({ fetch }) => {
	const [hero, trending, latest, fresh, upcoming, posts, schedule, watching] = await Promise.all([
		get<{ data: AnimeCardData[] }>(fetch, '/api/v1/anime/list?kind=trending&limit=10', { data: [] }),
		get<{ data: any[] }>(fetch, '/api/v1/top/anime?period=day&limit=10', { data: [] }),
		get<{ data: AnimeCardData[] }>(fetch, '/api/v1/anime/list?kind=latest&limit=24', { data: [] }),
		get<{ data: AnimeCardData[] }>(fetch, '/api/v1/anime/list?kind=seasonal&limit=24', { data: [] }),
		get<{ data: AnimeCardData[] }>(fetch, '/api/v1/anime/list?kind=upcoming&limit=24', { data: [] }),
		get<{ posts: any[] }>(fetch, '/api/v1/community/top-posts?limit=5', { posts: [] }),
		get<{ schedule: any[] }>(fetch, '/api/v1/schedule', { schedule: [] }),
		get<{ data: any[] }>(fetch, '/api/v1/watch/continue?limit=10', { data: [] })
	]);

	return {
		hero: hero.data,
		trending: trending.data,
		latest: latest.data,
		fresh: fresh.data,
		upcoming: upcoming.data,
		posts: posts.posts,
		schedule: schedule.schedule,
		watching: watching.data
	};
};
