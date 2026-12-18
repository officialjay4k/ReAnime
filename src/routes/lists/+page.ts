import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url, parent }) => {
	const { user } = await parent();
	// Upstream sends guests back to the landing page.
	if (!user) throw redirect(302, '/');
	const folder = url.searchParams.get('folder');
	const indexRes = await fetch('/api/v1/lists').catch(() => null);
	if (!indexRes || !indexRes.ok) {
		return { lists: [], folder: null, detail: null, signedIn: indexRes?.status !== 401 };
	}
	const index = await indexRes.json();
	if (!folder) return { lists: index.lists ?? [], folder: null, detail: null, signedIn: true };

	const detailRes = await fetch(`/api/v1/lists/${encodeURIComponent(folder)}`).catch(() => null);
	const detail = detailRes && detailRes.ok ? await detailRes.json() : null;
	return { lists: index.lists ?? [], folder, detail, signedIn: true };
};
