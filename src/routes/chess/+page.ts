import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [tables, ladder, user] = await Promise.all([
		fetch('/api/v1/chess/tables').catch(() => null),
		fetch('/api/v1/leaderboard').catch(() => null),
		fetch('/api/v1/user').catch(() => null)
	]);
	return {
		tables: tables && tables.ok ? (await tables.json()).tables ?? [] : [],
		ladder: ladder && ladder.ok ? (await ladder.json()).leaderboard ?? [] : [],
		user: user && user.ok ? await user.json() : null
	};
};
