import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { currentUser } from '$lib/server/store';

/** Settings screens are member-only; the shell is not a preview. */
export const load: PageServerLoad = ({ cookies, url }) => {
if (!currentUser(cookies)) {
throw redirect(307, `/?auth=login&next=${encodeURIComponent(url.pathname)}`);
}
return {};
};
