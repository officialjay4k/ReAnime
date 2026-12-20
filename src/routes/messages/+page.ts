import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent, url }) => {
	const { user } = await parent();
	if (!user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	const to = url.searchParams.get('to');
	const convs = await fetch('/api/v1/messages').catch(() => null);
	const list = convs && convs.ok ? ((await convs.json()).conversations ?? []) : [];
	const peer = to ?? list[0]?.username;
	const thread = peer
		? await fetch(`/api/v1/messages/thread?username=${encodeURIComponent(peer)}`).catch(() => null)
		: null;
	return {
		conversations: list,
		peer: peer ?? null,
		thread: thread && thread.ok ? await thread.json() : { messages: [] }
	};
};
