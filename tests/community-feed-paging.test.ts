import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * The feed scrolls by offset and switches order by tab, so both the paging and the
 * order have to survive the request: a "load more" that hands back page one fills
 * the board with copies of the same thread.
 */

const makePost = async (token: string, title: string, category = 'general') => {
	const res = await call(token, '/community/posts', {
		method: 'POST',
		body: { title, content: `${title} body`, category }
	});
	expect(res.status).toBe(200);
	return res.body.post;
};

const list = async (query: string) => {
	const res = await call(null, `/community/posts?${query}`);
	expect(res.status).toBe(200);
	return res.body as { posts: any[]; hasMore: boolean; total: number; offset: number };
};

describe('the community feed', () => {
	it('pages by offset instead of repeating page one', async () => {
		const anna = await signup();
		const stamp = Date.now();
		for (let i = 0; i < 4; i++) await makePost(anna.token, `offset row ${stamp} ${i}`);

		const first = await list(`sort=new&limit=2&offset=0`);
		const second = await list(`sort=new&limit=2&offset=2`);
		expect(first.posts).toHaveLength(2);
		expect(second.posts).toHaveLength(2);
		expect(second.offset).toBe(2);
		const overlap = first.posts.filter((p) => second.posts.some((q) => q.id === p.id));
		expect(overlap).toHaveLength(0);
	});

	it('reports whether another page exists', async () => {
		const anna = await signup();
		const stamp = Date.now();
		for (let i = 0; i < 3; i++) await makePost(anna.token, `more row ${stamp} ${i}`);
		const page = await list(`sort=new&limit=2&offset=0`);
		expect(page.hasMore).toBe(true);
		const beyond = await list(`sort=new&limit=2&offset=${page.total}`);
		expect(beyond.posts).toHaveLength(0);
		expect(beyond.hasMore).toBe(false);
	});

	it('orders top by votes and new by age', async () => {
		const anna = await signup();
		const stamp = Date.now();
		const quiet = await makePost(anna.token, `quiet row ${stamp}`);
		const loud = await makePost(anna.token, `loud row ${stamp}`);
		for (let i = 0; i < 3; i++) {
			const bob = await signup();
			const voted = await call(bob.token, `/community/posts/${loud.slug}/vote`, {
				method: 'POST',
				body: { direction: 1 }
			});
			expect(voted.status).toBe(200);
		}

		const top = await list(`sort=top&limit=50&offset=0`);
		const topIds = top.posts.map((p) => p.id);
		expect(topIds.indexOf(loud.id)).toBeLessThan(topIds.indexOf(quiet.id) + 1);
		expect(topIds.indexOf(loud.id)).toBeGreaterThanOrEqual(0);

		const fresh = await list(`sort=new&limit=50&offset=0`);
		const freshIds = fresh.posts.map((p) => p.id);
		expect(freshIds.indexOf(loud.id)).toBeLessThan(freshIds.indexOf(quiet.id));

		const old = await list(`sort=old&limit=50&offset=0`);
		const oldIds = old.posts.map((p) => p.id);
		expect(oldIds.indexOf(quiet.id)).toBeLessThan(oldIds.indexOf(loud.id));
	});

	it('narrows to one category when the board asks for one', async () => {
		const anna = await signup();
		const stamp = Date.now();
		await makePost(anna.token, `general row ${stamp}`, 'general');
		const filtered = await list(`sort=new&limit=50&offset=0&category=general`);
		expect(filtered.posts.every((p) => p.category === 'general')).toBe(true);
	});
});
