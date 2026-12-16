import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [user, levelUps, watchlist] = await Promise.all([
		fetch('/api/v1/user').catch(() => null),
		fetch('/api/v1/user/level-ups').catch(() => null),
		fetch('/api/v1/watch/continue?limit=8').catch(() => null)
	]);
	return {
		user: user && user.ok ? await user.json() : null,
		levelUps: levelUps && levelUps.ok ? await levelUps.json() : null,
		watching: watchlist && watchlist.ok ? (await watchlist.json()).data ?? [] : []
	};
};
