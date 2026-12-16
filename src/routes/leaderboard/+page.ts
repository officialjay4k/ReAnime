import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/leaderboard').catch(() => null);
	const data = res && res.ok ? await res.json() : { leaderboard: [] };
	return { leaderboard: data.leaderboard ?? [] };
};
