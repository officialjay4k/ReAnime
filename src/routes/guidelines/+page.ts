import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/guidelines').catch(() => null);
	return { guidelines: res && res.ok ? await res.json() : null };
};
