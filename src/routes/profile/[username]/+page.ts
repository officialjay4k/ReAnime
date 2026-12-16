import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/profile/${params.username}`).catch(() => null);
	if (!res) throw error(500, 'Profile unavailable');
	if (res.status === 404) throw error(404, 'No such user');
	return await res.json();
};
