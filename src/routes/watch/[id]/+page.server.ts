import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { canonicalSlug } from '$lib/server/slugs';

export const load: PageServerLoad = ({ params }) => {
	const canonical = canonicalSlug(params.id);
	if (!canonical) throw error(404, 'Anime not found');
	return { canonical };
};
