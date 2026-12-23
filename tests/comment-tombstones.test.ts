import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * Deleting a comment that already has answers must not take the answers with it.
 * The row becomes a placeholder so the thread keeps its shape, and the placeholder
 * accepts neither an edit nor a vote.
 */

const post = async (token: string, body: Record<string, unknown>) => {
	const res = await call(token, '/anime/comment', { method: 'POST', body });
	expect(res.status).toBe(200);
	return res.body.comment.id as string;
};

const thread = async (token: string, anime: string) => {
	const res = await call(token, `/anime/comments/${anime}/1`);
	expect(res.status).toBe(200);
	return res.body.comments as any[];
};

describe('deleting a comment', () => {
	it('keeps the answers and leaves a placeholder behind', async () => {
		const anna = await signup();
		const parent = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-anime:1',
			body: 'parent row'
		});
		const child = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-anime:1',
			parentId: parent,
			body: 'child row'
		});

		const removed = await call(anna.token, `/anime/comment/${parent}`, { method: 'DELETE' });
		expect(removed.status).toBe(200);
		expect(removed.body).toMatchObject({ success: true, tombstone: true });

		const [row] = await thread(anna.token, 'tomb-anime');
		expect(row.id).toBe(parent);
		expect(row.deleted).toBe(true);
		expect(row.body).toBe('');
		expect(row.replies.map((r: any) => r.id)).toEqual([child]);
		expect(row.replies[0].deleted).toBe(false);
	});

	it('drops a row nobody answered', async () => {
		const anna = await signup();
		const lone = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-alone:1',
			body: 'lone row'
		});

		const removed = await call(anna.token, `/anime/comment/${lone}`, { method: 'DELETE' });
		expect(removed.body).toMatchObject({ success: true, tombstone: false });
		expect(await thread(anna.token, 'tomb-alone')).toHaveLength(0);
	});

	it('refuses an edit or a vote on a placeholder', async () => {
		const anna = await signup();
		const parent = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-guard:1',
			body: 'parent row'
		});
		await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-guard:1',
			parentId: parent,
			body: 'child row'
		});
		await call(anna.token, `/anime/comment/${parent}`, { method: 'DELETE' });

		const edit = await call(anna.token, `/anime/comment/${parent}`, {
			method: 'PATCH',
			body: { body: 'back from the dead' }
		});
		expect(edit.status).toBe(400);

		const vote = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id: parent, likeState: 'like' }
		});
		expect(vote.status).toBe(400);
	});

	it('reports the direction a member voted so a reload can draw it', async () => {
		const anna = await signup();
		const id = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-vote:1',
			body: 'voted row'
		});
		await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'dislike' }
		});

		const [row] = await thread(anna.token, 'tomb-vote');
		expect(row).toMatchObject({ user_like: false, isUnliked: true, dislikes: 1 });
	});
});

describe('post threads', () => {
it('stores a comment written by slug where the reader looks', async () => {
const anna = await signup();
const made = await call(anna.token, '/community/posts', {
method: 'POST',
body: { title: `slug keyed ${Date.now()}`, content: 'body text', category: 'general' }
});
expect(made.status).toBe(200);
const slug = made.body.post.slug as string;

const posted = await call(anna.token, '/anime/comment', {
method: 'POST',
body: { targetType: 'post', targetId: slug, body: 'written through the slug' }
});
expect(posted.status).toBe(200);

const read = await call(anna.token, `/community/posts/${slug}/comments`);
expect(read.body.comments.map((c: any) => c.id)).toEqual([posted.body.comment.id]);
});
});
