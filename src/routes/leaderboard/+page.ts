import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [rank, top] = await Promise.all([
		fetch('/api/v1/leaderboard')
			.then((r) => (r.ok ? r.json() : { leaderboard: [] }))
			.catch(() => ({ leaderboard: [] })),
		fetch('/api/v1/top/anime?limit=5')
			.then((r) => (r.ok ? r.json() : { data: [] }))
			.catch(() => ({ data: [] }))
	]);
	const topAnime = (top.data ?? []).map((a: any) => ({
		anime_id: a.anime_id,
		title: a.title?.english ?? a.title?.user_preferred ?? a.title?.romaji,
		cover: a.cover_image?.medium ?? a.cover_image?.large,
		format: a.format,
		episodes: a.episodes
	}));
	return { leaderboard: rank.leaderboard ?? [], topAnime };
};
