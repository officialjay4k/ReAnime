import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { currentUser } from '$lib/server/store';

export const load: LayoutServerLoad = ({ cookies }) => {
	const session = currentUser(cookies);
	if (!session || session.user.role !== 'Admin')
		throw redirect(307, '/locked?page=Watch%20Together');
	return {};
};
