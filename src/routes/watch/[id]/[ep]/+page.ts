import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// The player keeps its episode in the query string, so an episode segment in the
// path is only ever a shared link written the other way round.
export const load: PageLoad = ({ params, url }) => {
	const target = new URL(`/watch/${params.id}`, url.origin);
	target.searchParams.set('ep', params.ep);
	for (const key of ['lang', 't'] as const) {
		const value = url.searchParams.get(key);
		if (value) target.searchParams.set(key, value);
	}
	redirect(308, target.pathname + target.search);
};
