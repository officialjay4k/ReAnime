import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/news/${params.slug}`);
	if (res.status === 404) throw error(404, 'Article not found');
	const data = await res.json();
	const list = await fetch('/api/v1/news').then((r) => (r.ok ? r.json() : null)).catch(() => null);
	return { ...data, more: (list?.data ?? []).filter((a: any) => a.slug !== params.slug).slice(0, 3) };
};
