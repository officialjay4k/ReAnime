import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { currentUser } from '$lib/server/store';

export const load: PageServerLoad = ({ cookies }) => {
	if (currentUser(cookies)) throw redirect(307, '/home');
	return {};
};
