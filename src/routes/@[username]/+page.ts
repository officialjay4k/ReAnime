import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const name = params.username;
	const [profileRes, xpRes] = await Promise.all([
		fetch(`/api/v1/public/${encodeURIComponent(name)}/profile`).catch(() => null),
		fetch(`/api/v1/public/${encodeURIComponent(name)}/xp`).catch(() => null)
	]);
	if (!profileRes || profileRes.status === 404) throw error(404, 'No such user');
	if (!profileRes.ok) throw error(500, 'Profile unavailable');

	const profile = await profileRes.json();
	const xp = xpRes && xpRes.ok ? await xpRes.json() : null;

	const statsRes = await fetch(`/api/v1/public/${encodeURIComponent(name)}/stats`).catch(
		() => null
	);
	const stats = statsRes?.ok ? await statsRes.json() : null;

	let watchlist: unknown = null;
	let watchlistPrivate = false;
	const listRes = await fetch(
		`/api/v1/public/${encodeURIComponent(name)}/watchlist?limit=500`
	).catch(() => null);
	if (listRes?.ok) watchlist = await listRes.json();
	else if (listRes?.status === 403) watchlistPrivate = true;

	return { ...profile, xpPublic: xp, statsPublic: stats, watchlist, watchlistPrivate };
};
