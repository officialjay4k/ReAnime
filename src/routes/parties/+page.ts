import type { PageLoad } from './$types';
import { error } from '@sveltejs/kit';

// Upstream has no parties surface: /parties is a plain 404.
export const load: PageLoad = () => {
	throw error(404, 'Not found');
};
