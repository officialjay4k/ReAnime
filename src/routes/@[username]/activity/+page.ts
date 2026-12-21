import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const name = params.username;
	const [profileRes, statsRes, xpRes] = await Promise.all([
		fetch(`/api/v1/public/${encodeURIComponent(name)}/profile`).catch(() => null),
		fetch(`/api/v1/public/${encodeURIComponent(name)}/stats`).catch(() => null),
		fetch(`/api/v1/public/${encodeURIComponent(name)}/xp`).catch(() => null)
	]);
	if (!profileRes || profileRes.status === 404) throw error(404, 'No such user');
	if (!profileRes.ok) throw error(500, 'Profile unavailable');
	const profile = await profileRes.json();
	return {
		...profile,
		stats: statsRes?.ok ? await statsRes.json() : null,
		xp: xpRes?.ok ? await xpRes.json() : null
	};
};
