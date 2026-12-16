import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const qs = url.searchParams.toString();
	const [res, config] = await Promise.all([
		fetch(`/api/v1/search${qs ? `?${qs}` : ''}`).catch(() => null),
		fetch('/api/v1/site/config').then((r) => r.json()).catch(() => null)
	]);
	const data = res && res.ok ? await res.json() : { results: [], total: 0, page: 1, last_page: 1 };
	return { ...data, config };
};
