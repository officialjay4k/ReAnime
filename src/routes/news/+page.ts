import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const page = url.searchParams.get('page') ?? '1';
	const res = await fetch(`/api/v1/news?page=${page}`).catch(() => null);
	const data = res && res.ok ? await res.json() : { data: [], total: 0, page: 1, totalPages: 1 };
	const trending = await fetch('/api/v1/search/trending').then((r) => (r.ok ? r.json() : null)).catch(() => null);
	return { ...data, trending: trending?.data ?? [] };
};
