import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch, url }) => {
	const res = await fetch(`/api/v1/watch/${params.id}`);
	if (res.status === 404) throw error(404, 'Anime not found');
	if (!res.ok) throw error(res.status, 'Could not load that episode');
	const data = await res.json();
	return {
		...data,
		ep: url.searchParams.get('ep') ?? '1',
		lang: url.searchParams.get('lang') ?? 'sub',
		server: url.searchParams.get('server') ?? 'HD-1'
	};
};
