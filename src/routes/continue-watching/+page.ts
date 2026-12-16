import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

// Upstream bounces signed-out visitors back to the home hero; the list only
// exists for a signed-in viewer.
export const load: PageLoad = async ({ fetch, parent }) => {
	const { user } = await parent();
	if (!user) throw redirect(302, '/home');
	const res = await fetch('/api/v1/watch/continue?limit=48').catch(() => null);
	return { items: res && res.ok ? (await res.json()).data ?? [] : [] };
};
