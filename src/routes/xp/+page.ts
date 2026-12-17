import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/user/xp');
	return {
		xp: res.ok ? await res.json() : null
	};
};
