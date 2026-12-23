import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * Deleting a comment deletes the thread under it. A tombstone kept the replies in
 * place but left the author's words half-present, which is the complaint the
 * cascade answers: the branch goes, the rest of the thread stays.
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
	it('takes the answers with it and leaves the rest of the thread', async () => {
		const anna = await signup();
		const keep = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-anime:1',
			body: 'unrelated row'
		});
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
		await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-anime:1',
			parentId: child,
			body: 'grandchild row'
		});

		const removed = await call(anna.token, `/anime/comment/${parent}`, { method: 'DELETE' });
		expect(removed.status).toBe(200);
		expect(removed.body).toMatchObject({ success: true, deleted: true, removed: 3 });

		const rows = await thread(anna.token, 'tomb-anime');
		expect(rows.map((r) => r.id)).toEqual([keep]);
	});

	it('drops a row nobody answered', async () => {
		const anna = await signup();
		const lone = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-alone:1',
			body: 'lone row'
		});

		const removed = await call(anna.token, `/anime/comment/${lone}`, { method: 'DELETE' });
		expect(removed.body).toMatchObject({ success: true, deleted: true, removed: 1 });
		expect(await thread(anna.token, 'tomb-alone')).toHaveLength(0);
	});

	it('leaves nothing behind to edit or vote on', async () => {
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
		expect(edit.status).toBe(404);

		const vote = await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id: parent, likeState: 'like' }
		});
		expect(vote.status).toBe(404);
	});

	it('refuses a delete from a member who did not write it', async () => {
		const anna = await signup();
		const bob = await signup();
		const mine = await post(anna.token, {
			targetType: 'episode',
			targetId: 'tomb-owner:1',
			body: 'mine to keep'
		});
		const attempt = await call(bob.token, `/anime/comment/${mine}`, { method: 'DELETE' });
		expect(attempt.status).toBe(403);
		expect((await thread(anna.token, 'tomb-owner')).map((r) => r.id)).toEqual([mine]);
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

		// One vote per person: pressing dislike again takes it back.
		await call(anna.token, '/anime/comment/like', {
			method: 'POST',
			body: { id, likeState: 'none' }
		});
		const [after] = await thread(anna.token, 'tomb-vote');
		expect(after).toMatchObject({ user_like: false, isUnliked: false, dislikes: 0 });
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
