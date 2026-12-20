import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	// The layout already resolved the account; asking again is a 401 when signed out.
	const { user: me } = await parent();
	if (!me) return { user: null, levelUps: null, watching: [] };
	const [levelUps, watchlist] = await Promise.all([
		fetch('/api/v1/user/level-ups').catch(() => null),
		fetch('/api/v1/watch/continue?limit=8').catch(() => null)
	]);
	return {
		user: { user: me },
		levelUps: levelUps && levelUps.ok ? await levelUps.json() : null,
		watching: watchlist && watchlist.ok ? ((await watchlist.json()).data ?? []) : []
	};
};
