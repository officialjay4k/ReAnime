import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { currentUser } from '$lib/server/store';

export const load: LayoutServerLoad = ({ cookies, url }) => {
	const session = currentUser(cookies);
	// A party is for everyone who can watch: the room itself decides who may join.
	if (!session) throw redirect(307, `/login?next=${encodeURIComponent(url.pathname)}`);
	return {};
};
