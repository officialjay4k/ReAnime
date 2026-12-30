import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	const { user } = await parent();
	if (!user) return { friends: [], requests: [], sent: [] };
	const [friends, requests] = await Promise.all([
		fetch('/api/v1/friends').catch(() => null),
		fetch('/api/v1/friends/requests').catch(() => null)
	]);
	// The endpoint answers with incoming/outgoing buckets; this tab lists the first.
	const asked = requests && requests.ok ? await requests.json() : {};
	return {
		friends: friends && friends.ok ? ((await friends.json()).friends ?? []) : [],
		requests: asked.incoming ?? [],
		sent: asked.outgoing ?? []
	};
};
