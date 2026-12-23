import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

const create = async (token: string, title: string) => {
const res = await call(token, '/community/posts', {
method: 'POST',
body: { title, content: `${title} body`, category: 'general' }
});
expect(res.status).toBe(200);
return res.body.post;
};

describe('community post editing', () => {
it('lets the author rewrite title and body', async () => {
const author = await signup();
const post = await create(author.token, 'Original title here');
const res = await call(author.token, `/community/posts/${post.id}`, {
method: 'PATCH',
body: { title: 'Edited title here', content: 'Edited body' }
});
expect(res.status).toBe(200);
expect(res.body.post.title).toBe('Edited title here');
expect(res.body.post.content).toBe('Edited body');

const reread = await call(author.token, `/community/posts/${post.slug}`);
expect(reread.body.post.title).toBe('Edited title here');
});

it('refuses edits from another account', async () => {
const author = await signup();
const other = await signup();
const post = await create(author.token, 'Someone else thread');
const res = await call(other.token, `/community/posts/${post.id}`, {
method: 'PATCH',
body: { title: 'Hijacked title', content: 'nope' }
});
expect(res.status).toBe(403);
});

it('rejects a title that is too short', async () => {
const author = await signup();
const post = await create(author.token, 'Valid length title');
const res = await call(author.token, `/community/posts/${post.id}`, {
method: 'PATCH',
body: { title: 'ab' }
});
expect(res.status).toBe(400);
});
});
