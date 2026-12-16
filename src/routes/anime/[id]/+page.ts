import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/anime/${params.id}`);
	if (res.status === 404) throw error(404, 'Anime not found');
	if (!res.ok) throw error(res.status, 'Could not load that anime');
	const data = await res.json();
	const rating = await fetch(`/api/v1/anime/${params.id}/rating`).then((r) => (r.ok ? r.json() : null));
	return { ...data, rating };
};
