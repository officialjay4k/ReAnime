import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const sort = url.searchParams.get('sort') ?? 'new';
	// A title page links here to show the threads filed against that anime.
	const discuss = url.searchParams.get('discuss');
	const filter = discuss ? `&anime=${encodeURIComponent(discuss)}` : '';
	const [postsRes, boardRes, catsRes, statsRes, pinnedRes] = await Promise.all([
		fetch(`/api/v1/community/posts?sort=${sort}${filter}`).catch(() => null),
		fetch('/api/v1/leaderboard').catch(() => null),
		fetch('/api/v1/community/categories').catch(() => null),
		fetch('/api/v1/community/stats').catch(() => null),
		fetch('/api/v1/community/trending-posts?limit=5').catch(() => null)
	]);
	const data = postsRes && postsRes.ok ? await postsRes.json() : { posts: [], total: 0 };
	const board = boardRes && boardRes.ok ? await boardRes.json() : { leaderboard: [] };
	const cats = catsRes && catsRes.ok ? await catsRes.json() : { categories: [] };
	const stats = statsRes && statsRes.ok ? await statsRes.json() : null;
	const pinned = pinnedRes && pinnedRes.ok ? await pinnedRes.json() : { posts: [] };
	const top = (board.leaderboard ?? []).slice(0, 5);
	// Legacy rows can lack an id, and the feed keys on it.
	const posts = ((data.posts ?? []) as any[]).map((post, i) => ({
		...post,
		id: post.id ?? post.slug ?? `post-${i}`
	}));
	return {
		...data,
		posts,
		sort,
		discuss,
		categories: cats.categories ?? [],
		stats: stats ? { online: stats.online_count, members: stats.members } : null,
		// The trending endpoint can hand back the same story twice; the rail keys on id.
		trending: ((pinned.posts ?? []) as any[])
			.map((p, i) => ({
				...p,
				id: p.id ?? p.slug ?? `trending-${i}`,
				href: p.href ?? `/community/${p.id}`
			}))
			.filter((p, i, all) => all.findIndex((other) => other.id === p.id) === i),
		topWeek: top.map((u: any, i: number) => ({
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
