import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/leaderboard')
		.then((r) => (r.ok ? r.json() : null))
		.catch(() => null);
	return {
		rankings: res ?? { podium: [], contenders: [], top_comments: [], top_anime: [] }
	};
};
