import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

// Upstream serves the settings shell for every unknown /profile/* segment.
export const load: PageLoad = () => {
	throw redirect(307, '/profile/preferences');
};
