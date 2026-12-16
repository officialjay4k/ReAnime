import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const qs = url.searchParams.toString();
	const q = new URLSearchParams(qs);
	if (!q.has('limit')) q.set('limit', '36');
	if (!q.has('offset')) q.set('offset', '0');
	const [res, config] = await Promise.all([
		fetch(`/api/v1/search?${q.toString()}`).catch(() => null),
		fetch('/api/v1/site/config').then((r) => r.json()).catch(() => null)
	]);
	const payload = res && res.ok ? await res.json() : { results: [], total: 0, limit: 20, offset: 0 };
	const limit = payload.limit || 20;
	return {
		...payload,
		data: payload.results ?? [],
		page: Math.floor((payload.offset ?? 0) / limit) + 1,
		totalPages: Math.max(1, Math.ceil((payload.total ?? 0) / limit)),
		config
	};
};
