import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/watch2gether/rooms/${params.slug}`).catch(() => null);
	if (!res) throw error(503, 'Watch parties are unavailable right now');
	if (res.status === 404) throw error(404, 'That room does not exist');
	const data = await res.json().catch(() => null);
	if (!data) throw error(503, 'Watch parties are unavailable right now');
	return data;
};
