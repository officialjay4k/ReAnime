import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	// XP is per account; the layout already knows whether there is one.
	const { user } = await parent();
	if (!user) return { xp: null };
	const res = await fetch('/api/v1/user/xp').catch(() => null);
	return {
		xp: res && res.ok ? await res.json().catch(() => null) : null
	};
};
