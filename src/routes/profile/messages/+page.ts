import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

/**
 * `/api/v1/messages` groups by peer and returns `{ peer, last_message, time }`,
 * while the sidebar wants a flat row. Normalising here keeps the markup honest
 * and means a peer with no profile picture still has a name to render.
 */
export const load: PageLoad = async ({ fetch, parent, url }) => {
	const { user } = await parent();
	if (!user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);

	const convs = await fetch('/api/v1/messages').catch(() => null);
	const raw = convs && convs.ok ? ((await convs.json()).conversations ?? []) : [];
	const conversations = raw
		.map((c: any) => ({
			username: c.peer?.username ?? '',
			pfp: c.peer?.pfp ?? '',
			last: c.last_message ?? '',
			time: c.time ?? '',
			unread: Number(c.unread ?? 0)
		}))
		.filter((c: { username: string }) => c.username);

	const to = url.searchParams.get('to')?.replace(/^@/, '') ?? '';
	const peer = to || conversations[0]?.username || null;

	const thread = peer
		? await fetch(`/api/v1/messages/thread?with=${encodeURIComponent(peer)}`)
				.then((r) => (r.ok ? r.json() : { messages: [] }))
				.catch(() => ({ messages: [] }))
		: { messages: [] };

	return { conversations, peer: peer ?? null, thread };
};
