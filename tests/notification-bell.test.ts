import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';

/**
 * The bell (ug000025): the count field the header reads, a like that reaches the
 * author exactly once, and a row that can be read on its own without clearing
 * every other notice.
 */

const unreadCount = async (token: string) => {
const res = await call(token, '/notifications/count');
expect(res.status).toBe(200);
return res.body as { count: number; total: number; community: number };
};

const inbox = async (token: string) => {
const res = await call(token, '/notifications');
expect(res.status).toBe(200);
return (res.body.notifications ?? []) as { id: string; title: string; body: string; read: boolean }[];
};

const makePost = async (token: string) => {
const res = await call(token, '/community/posts', {
method: 'POST',
body: { title: `bell probe ${Math.random().toString(36).slice(2, 8)}`, content: 'body', category: 'general' }
});
expect(res.status).toBe(200);
return String(res.body.post?.id ?? res.body.id);
};

describe('notification bell', () => {
it('reports the same unread number as count and total', async () => {
const author = await signup();
const reader = await signup();
const post = await makePost(author.token);
await call(reader.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });

const counts = await unreadCount(author.token);
expect(counts.count).toBe(counts.total);
expect(counts.count).toBeGreaterThan(0);
});

it('tells the author of a post about a like once per member', async () => {
const author = await signup();
const reader = await signup();
const post = await makePost(author.token);

await call(reader.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });
const first = (await inbox(author.token)).filter((n) => n.title === 'New like');
expect(first).toHaveLength(1);
expect(first[0].body).toContain('liked your post');

// Taking the vote back and liking again is not a second notice while the
// first one is still unread.
await call(reader.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 0 } });
await call(reader.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });
const again = (await inbox(author.token)).filter((n) => n.title === 'New like');
expect(again).toHaveLength(1);
});

it('never tells a member about their own like', async () => {
const author = await signup();
const post = await makePost(author.token);
await call(author.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });
const mine = (await inbox(author.token)).filter((n) => n.title === 'New like');
expect(mine).toHaveLength(0);
});

it('clears one row without clearing the rest', async () => {
const author = await signup();
const one = await signup();
const two = await signup();
const post = await makePost(author.token);
await call(one.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });
await call(two.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });

const rows = (await inbox(author.token)).filter((n) => n.title === 'New like');
expect(rows).toHaveLength(2);
const before = (await unreadCount(author.token)).count;

const res = await call(author.token, `/notifications/${rows[0].id}/read`, { method: 'POST' });
expect(res.status).toBe(200);
expect(res.body.unread).toBe(before - 1);

const after = await inbox(author.token);
expect(after.find((n) => n.id === rows[0].id)?.read).toBe(true);
expect(after.find((n) => n.id === rows[1].id)?.read).toBe(false);
});

it('refuses to read a notice that belongs to somebody else', async () => {
const author = await signup();
const other = await signup();
const reader = await signup();
const post = await makePost(author.token);
await call(reader.token, `/community/posts/${post}/vote`, { method: 'POST', body: { direction: 1 } });
const [row] = (await inbox(author.token)).filter((n) => n.title === 'New like');
const res = await call(other.token, `/notifications/${row.id}/read`, { method: 'POST' });
expect(res.status).toBe(404);
});
});
