import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	// The right rail mirrors the hub's cards, so the thread load pulls the same
	// stats, category counts and weekly board the hub uses.
	const [res, commentsRes, catsRes, statsRes, boardRes] = await Promise.all([
		fetch(`/api/v1/community/posts/${params.slug}`),
		fetch(`/api/v1/community/posts/${params.slug}/comments`).catch(() => null),
		fetch('/api/v1/community/categories').catch(() => null),
		fetch('/api/v1/community/stats').catch(() => null),
		fetch('/api/v1/leaderboard').catch(() => null)
	]);
	if (res.status === 404) throw error(404, 'Thread not found');
	const data = await res.json();
	const comments = commentsRes && commentsRes.ok ? ((await commentsRes.json()).comments ?? []) : [];
	const cats = catsRes && catsRes.ok ? await catsRes.json() : { categories: [] };
	const stats = statsRes && statsRes.ok ? await statsRes.json() : null;
	const board = boardRes && boardRes.ok ? await boardRes.json() : { leaderboard: [] };
	return {
		...data,
		comments,
		categories: (cats.categories ?? []) as { name: string; count?: number }[],
		stats: stats ? { online: stats.online_count, members: stats.members } : null,
		topWeek: (board.leaderboard ?? []).slice(0, 5).map((u: any, i: number) => ({
			rank: i + 1,
			username: u.username,
			display: u.display_name ?? u.username,
			avatar: u.avatar ?? u.pfp,
			frame: u.frame ?? u.avatar_frame ?? '',
			xp: typeof u.xp === 'string' ? u.xp : Number(u.xp ?? 0).toLocaleString('en-US'),
			color: u.rn_color ?? '',
			rn_class: u.rn_class ?? '',
			delay: u.rn_delay ?? ''
		}))
	};
};
