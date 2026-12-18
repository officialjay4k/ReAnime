/**
 * Mirrors the public community endpoints into data/community.json.
 *
 * Posts, categories, counters and the pinned carousel are all served to
 * logged-out visitors, so the snapshot holds exactly what a browser receives.
 * Run with `node scripts/sync-community.mjs`.
 */
import { writeFile } from 'node:fs/promises';

const BASE = 'https://reanime.cz/api/v1';
const SORTS = ['hot', 'new', 'top', 'old'];
const PAGES = [1, 2, 3];

const get = async (path) => {
	const res = await fetch(`${BASE}${path}`, {
		headers: { 'user-agent': 'Mozilla/5.0 (compatible; reanime-mirror/1.0)' }
	});
	if (!res.ok) throw new Error(`${path} -> ${res.status}`);
	return res.json();
};

const posts = {};
for (const sort of SORTS) {
	posts[sort] = {};
	for (const page of PAGES) {
		const data = await get(`/community/posts?sort=${sort}&page=${page}`);
		posts[sort][page] = data;
		console.log(`posts ${sort} p${page}: ${data.posts?.length ?? 0} hasMore=${data.hasMore}`);
	}
}

const categories = await get('/community/categories');
const stats = await get('/community/stats');
const topPosts = await get('/community/top-posts?limit=5');

await writeFile(
	'data/community.json',
	JSON.stringify({ posts, categories: categories.categories, stats, topPosts: topPosts.posts })
);
console.log('wrote data/community.json');
