import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/watch2gether/rooms/${params.slug}`);
	if (res.status === 404) throw error(404, 'That room does not exist');
	return await res.json();
};
