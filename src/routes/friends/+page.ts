import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [friends, requests] = await Promise.all([
		fetch('/api/v1/friends').catch(() => null),
		fetch('/api/v1/friends/requests').catch(() => null)
	]);
	return {
		friends: friends && friends.ok ? (await friends.json()).friends ?? [] : [],
		requests: requests && requests.ok ? (await requests.json()).requests ?? [] : []
	};
};
