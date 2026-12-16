import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/status').catch(() => null);
	return { status: res && res.ok ? await res.json() : { services: [], incidents: [] } };
};
