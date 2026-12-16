import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/community/posts/${params.slug}`);
	if (res.status === 404) throw error(404, 'Thread not found');
	const data = await res.json();
	return data;
};
