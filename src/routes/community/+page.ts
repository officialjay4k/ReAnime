import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const sort = url.searchParams.get('sort') ?? 'hot';
	const res = await fetch(`/api/v1/community/posts?sort=${sort}`).catch(() => null);
	const data = res && res.ok ? await res.json() : { posts: [], total: 0 };
	return { ...data, sort };
};
