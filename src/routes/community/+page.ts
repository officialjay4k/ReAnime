import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const sort = url.searchParams.get('sort') ?? 'new';
	const [postsRes, boardRes, statsRes] = await Promise.all([
		fetch(`/api/v1/community/posts?sort=${sort}`).catch(() => null),
		fetch('/api/v1/leaderboard').catch(() => null),
		fetch('/api/v1/stats/online').catch(() => null)
	]);
	const data = postsRes && postsRes.ok ? await postsRes.json() : { posts: [], total: 0 };
	const board = boardRes && boardRes.ok ? await boardRes.json() : { leaderboard: [] };
	const stats = statsRes && statsRes.ok ? await statsRes.json() : { online: 0, members: 0 };
	const top = (board.leaderboard ?? []).slice(0, 5);
	return {
		...data,
		sort,
		stats,
		topWeek: top.map((u: any, i: number) => ({
			rank: i + 1,
			username: u.username,
			display: u.display_name ?? u.username,
			avatar: u.avatar ?? u.pfp,
			frame: u.frame ?? u.avatar_frame ?? '',
			xp: Number(u.xp ?? 0).toLocaleString('en-US'),
			color: u.rn_color ?? '',
			rn_class: u.rn_class ?? '',
			delay: u.rn_delay ?? ''
		}))
	};
};
