import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';
import { detailFor } from '../src/lib/server/anime-detail';

/**
 * Threads filed against a title. The detail page lists the threads whose `anime`
 * matches the slug it is rendering, so the attachment, the filter and the ordering
 * all have to agree or the section stays empty or shows the wrong board.
 */

const ANIME = 'one-piece-xamk74';
const OTHER = 'naruto-bjfend';

const create = async (token: string, title: string, anime?: string) => {
	const res = await call(token, '/community/posts', {
		method: 'POST',
		body: { title, content: `${title} body`, category: 'general', ...(anime ? { anime } : {}) }
	});
	expect(res.status).toBe(200);
	return res.body.post;
};

describe('title discussions', () => {
	it('keeps the mirrored discussions node as the `{posts, total}` envelope the page reads', () => {
		const detail = detailFor(ANIME);
		expect(detail).toBeTruthy();
		expect(Array.isArray(detail!.discussions)).toBe(false);
		expect(detail!.discussions.posts).toEqual([]);
		expect(detail!.discussions.total).toBe(0);
	});

	it('attaches the catalogue entry a thread was filed against', async () => {
		const anna = await signup();
		const post = await create(anna.token, 'Mugiwara chase thread', ANIME);

		expect(post.anime?.slug).toBe(ANIME);
		expect(post.anime?.title).toBeTruthy();
		expect(post.anime?.cover).toBeTruthy();
	});

	it('keeps a thread without an attachment unattached', async () => {
		const anna = await signup();
		const post = await create(anna.token, 'General chatter');
		expect(post.anime).toBeNull();
	});

	it('ignores a slug that is not in the catalogue', async () => {
		const anna = await signup();
		const post = await create(anna.token, 'Filing against nothing', 'not-a-real-title-zzz');
		expect(post.anime).toBeNull();
	});

	it('filters the board down to one title', async () => {
		const anna = await signup();
		const mine = await create(anna.token, 'Filed against One Piece', ANIME);
		const other = await create(anna.token, 'Filed against Naruto', OTHER);
		await create(anna.token, 'Filed against nothing at all');

		const filtered = await call(null, `/community/posts?anime=${ANIME}`);
		expect(filtered.status).toBe(200);
		const slugs = filtered.body.posts.map((p: { slug: string }) => p.slug);
		expect(slugs).toContain(mine.slug);
		expect(slugs).not.toContain(other.slug);
		expect(filtered.body.posts.every((p: { anime?: { slug: string } }) => p.anime?.slug === ANIME)).toBe(
			true
		);
	});

	it('answers the board’s own `discuss` spelling of the filter', async () => {
		const anna = await signup();
		const mine = await create(anna.token, 'Discuss alias thread', ANIME);

		const filtered = await call(null, `/community/posts?discuss=${ANIME}`);
		expect(filtered.body.posts.map((p: { slug: string }) => p.slug)).toContain(mine.slug);
	});

	it('orders by votes for `sort=top` and by date for `sort=new`', async () => {
		const anna = await signup();
		const quiet = await create(anna.token, 'Quiet thread', ANIME);
		const loud = await create(anna.token, 'Loud thread', ANIME);

		for (let i = 0; i < 3; i += 1) {
			const voter = await signup();
			const voted = await call(voter.token, `/community/posts/${loud.id}/vote`, {
				method: 'POST',
				body: { direction: 1 }
			});
			expect(voted.status).toBe(200);
		}

		const top = await call(null, `/community/posts?sort=top&anime=${ANIME}`);
		expect(top.body.posts[0].slug).toBe(loud.slug);
		expect(top.body.posts.find((p: { slug: string }) => p.slug === quiet.slug)).toBeTruthy();

		const fresh = await call(null, `/community/posts?sort=new&anime=${ANIME}`);
		expect(fresh.body.posts[0].slug).toBe(loud.slug);
		expect(fresh.body.sort).toBe('new');
	});
});
