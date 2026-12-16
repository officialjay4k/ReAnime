import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/user/sync').catch(() => null);
	return { sync: res && res.ok ? await res.json() : {} };
};
