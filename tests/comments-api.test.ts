import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * Comment likes and post votes, over the router. Both shapes of the like call
 * are covered because old callers still send `like: false` while the player
 * sends `likeState`, and a mismatch between them is exactly how a like silently
 * stops counting.
 */

const post = async (token: string, body: Record<string, unknown>) => {
	const res = await call(token, '/anime/comment', { method: 'POST', body });
	expect(res.status).toBe(200);
	return res.body.comment.id as string;
};

describe('comment likes', () => {
	it('counts a like, a dislike and a clear', async () => {
		const anna = await signup();
		const id = await post(anna.token, {
			targetType: 'episode',
			targetId: 'probe-anime:1',
			body: 'probe'
		});

		const liked = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'like' }
		});
		expect(liked.body).toMatchObject({ likes: 1, dislikes: 0, likeState: 'like', isLiked: true });

		const disliked = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'dislike' }
		});
		expect(disliked.body).toMatchObject({ likes: 0, dislikes: 1, likeState: 'dislike' });

		const cleared = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'none' }
		});
		expect(cleared.body).toMatchObject({ likes: 0, dislikes: 0, likeState: 'none' });
	});

	it('keeps the old `like: true|false` shape working', async () => {
		const anna = await signup();
		const id = await post(anna.token, {
			targetType: 'episode',
			targetId: 'probe-anime:2',
			body: 'probe'
		});

		const on = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, like: true }
		});
		expect(on.body).toMatchObject({ likes: 1, likeState: 'like' });

		const off = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, like: false }
		});
		expect(off.body).toMatchObject({ likes: 0, likeState: 'none' });
	});

	it('treats a second like as the same member taking it back', async () => {
		const anna = await signup();
		const id = await post(anna.token, {
			targetType: 'episode',
			targetId: 'probe-anime:3',
			body: 'probe'
		});
		await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'like' }
		});
		// A click on a vote that is already set clears it, which is what the button shows.
		const again = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'like' }
		});
		expect(again.body).toMatchObject({ likes: 0, likeState: 'none' });
	});

	it('counts a second member separately', async () => {
		const anna = await signup();
		const ben = await signup();
		const id = await post(anna.token, {
			targetType: 'episode',
			targetId: 'probe-anime:4',
			body: 'probe'
		});
		await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'like' }
		});
		const both = await call(ben.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'like' }
		});
		expect(both.body.likes).toBe(2);
	});

	it('answers 404 for a comment that does not exist', async () => {
		const anna = await signup();
		const res = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id: 'nope', likeState: 'like' }
		});
		expect(res.status).toBe(404);
	});

	it('needs a session to like', async () => {
		const res = await call(null, '/anime/comment/like', {
			method: 'POST',
			body: { id: 'x', likeState: 'like' }
		});
		expect(res.status).toBe(401);
		expect(res.body.success).toBe(false);
	});
});

describe('post votes', () => {
	it('counts an up vote and flips to a down vote without stacking', async () => {
		const anna = await signup();
		const created = await call(anna.token, '/community/posts', {
			method: 'POST',
			body: { title: `vote probe ${Date.now()}`, content: 'probe', category: 'General' }
		});
		expect(created.status).toBe(200);
		const id = created.body.post.id as string;

		const up = await call(anna.token, `/community/posts/${id}/vote`, {
			method: 'POST',
			body: { direction: 1 }
		});
		expect(up.status).toBe(200);
		expect(up.body.votes).toBe(1);
		expect(up.body.user_vote).toBe(1);

		const down = await call(anna.token, `/community/posts/${id}/vote`, {
			method: 'POST',
			body: { direction: -1 }
		});
		expect(down.body.votes).toBe(-1);
		expect(down.body.user_vote).toBe(-1);
	});

	it('answers 404 for a post that does not exist', async () => {
		const anna = await signup();
		const res = await call(anna.token, '/community/posts/nope/vote', {
			method: 'POST',
			body: { direction: 1 }
		});
		expect(res.status).toBe(404);
	});
});

describe('comment replies', () => {
it('files a reply under its parent and serves it from the parent thread', async () => {
const anna = await signup();
const parent = await post(anna.token, {
targetType: 'episode',
targetId: 'reply-anime:1',
body: 'parent row'
});
const reply = await post(anna.token, {
targetType: 'episode',
targetId: 'reply-anime:1',
parentId: parent,
body: 'child row'
});

const roots = await call(anna.token, '/anime/comments/reply-anime/1');
const row = (roots.body.comments as any[]).find((c) => c.id === parent);
expect(row.replies.map((r: any) => r.id)).toEqual([reply]);
expect(row.reply_count).toBe(1);

const thread = await call(anna.token, `/anime/comments/reply-anime/1?parent_id=${parent}`);
expect((thread.body.comments as any[]).map((c) => c.id)).toEqual([reply]);
});
});
