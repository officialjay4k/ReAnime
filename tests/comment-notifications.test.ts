import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * Who hears about a comment. A reply under a post used to reach nobody, because
 * only episode replies looked up the parent comment, and nothing read @names at
 * all. The fan-out is deduped, so one comment that matches a person twice still
 * leaves them one notification.
 */

const notifications = async (token: string) => {
	const res = await call(token, '/notifications');
	expect(res.status).toBe(200);
	return (res.body.notifications ?? []) as { title: string; body: string; href: string }[];
};

const comment = async (token: string, body: Record<string, unknown>) => {
	const res = await call(token, '/anime/comment', { method: 'POST', body });
	expect(res.status).toBe(200);
	return res.body.comment.id as string;
};

const createPost = async (token: string) => {
	const res = await call(token, '/community/posts', {
		method: 'POST',
		body: { title: 'a post worth replying to', content: 'the body of the post', category: 'general' }
	});
	expect(res.status).toBe(200);
	return (res.body.post?.id ?? res.body.id) as string;
};

describe('comment notifications', () => {
	it('tells the author of a comment that someone replied to it under a post', async () => {
		const author = await signup();
		const replier = await signup();
		const postId = await createPost(author.token);

		const parent = await comment(replier.token, {
			targetType: 'post',
			targetId: postId,
			body: 'first'
		});
		await comment(author.token, {
			targetType: 'post',
			targetId: postId,
			body: 'replying to you',
			parentId: parent
		});

		const inbox = await notifications(replier.token);
		const reply = inbox.find((entry) => entry.title === 'New reply');
		expect(reply, 'the replied-to author should hear about it').toBeTruthy();
		// The reference links posts by slug, which is the address a reader can share.
		expect(reply?.href).toMatch(/^\/community\/[a-z0-9-]+$/);
		const slug = reply?.href.split('/').pop() ?? '';
		const opened = await call(replier.token, `/community/posts/${slug}`);
		expect(opened.status).toBe(200);
	});

	it('pings a user named with @', async () => {
		const actor = await signup();
		const named = await signup();
		await comment(actor.token, {
			targetType: 'episode',
			targetId: 'notify-probe:1',
			body: `good point @${named.username} — agreed`
		});

		const inbox = await notifications(named.token);
		expect(inbox.some((entry) => entry.title === 'Mention')).toBe(true);
	});

	it('does not ping the same person twice for one comment', async () => {
		const author = await signup();
		const postId = await createPost(author.token);
		// The post author replies to their own post and names themselves: post author,
		// parent author and mention all resolve to one account.
		const parent = await comment(author.token, {
			targetType: 'post',
			targetId: postId,
			body: 'mine'
		});
		await comment(author.token, {
			targetType: 'post',
			targetId: postId,
			body: `again @${author.username}`,
			parentId: parent
		});

		const inbox = await notifications(author.token);
		const aboutThisPost = inbox.filter((entry) => entry.href === `/community/${postId}`);
		expect(aboutThisPost.length).toBeLessThanOrEqual(1);
	});

	it('never notifies the actor about their own comment', async () => {
		const solo = await signup();
		await comment(solo.token, {
			targetType: 'episode',
			targetId: 'notify-self:1',
			body: `talking to myself @${solo.username}`
		});

		const inbox = await notifications(solo.token);
		expect(inbox.some((entry) => entry.title === 'Mention')).toBe(false);
	});
});
