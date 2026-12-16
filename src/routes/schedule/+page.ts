import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/schedule').catch(() => null);
	const data = res && res.ok ? await res.json() : { schedule: [] };
	return { schedule: data.schedule ?? [] };
};
