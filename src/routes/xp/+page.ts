import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	// XP is per account; the layout already knows whether there is one.
	const { user } = await parent();
	if (!user) return { xp: null };
	const res = await fetch('/api/v1/user/xp');
	return {
		xp: res.ok ? await res.json() : null
	};
};
