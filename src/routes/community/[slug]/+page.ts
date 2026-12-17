import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	const [res, commentsRes] = await Promise.all([
		fetch(`/api/v1/community/posts/${params.slug}`),
		fetch(`/api/v1/community/posts/${params.slug}/comments`).catch(() => null)
	]);
	if (res.status === 404) throw error(404, 'Thread not found');
	const data = await res.json();
	const comments = commentsRes && commentsRes.ok ? (await commentsRes.json()).comments ?? [] : [];
	return { ...data, comments };
};
