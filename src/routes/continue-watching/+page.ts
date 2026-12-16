import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/watch/continue?limit=48').catch(() => null);
	return { items: res && res.ok ? (await res.json()).data ?? [] : [] };
};
