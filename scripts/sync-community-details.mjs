/**
 * Mirrors the community post details and their first page of comments.
 *
 * Both endpoints are public. Post ids come from the listing snapshot and the
 * pinned carousel. Run with `node scripts/sync-community-details.mjs`.
 */
import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://reanime.cz/api/v1';
const get = async (path) => {
const res = await fetch(`${BASE}${path}`, {
headers: { 'user-agent': 'Mozilla/5.0 (compatible; reanime-mirror/1.0)' }
});
if (!res.ok) return null;
return res.json();
};

const file = 'data/community.json';
const store = JSON.parse(await readFile(file, 'utf8'));

const ids = new Set();
for (const sort of Object.keys(store.posts)) {
for (const page of Object.values(store.posts[sort])) {
for (const post of page.posts) ids.add(post.id);
}
}
for (const pinned of store.trending ?? []) ids.add(pinned.id);

const details = {};
let comments = 0;
for (const id of ids) {
const detail = await get(`/community/posts/${id}`);
if (!detail?.post) continue;
const thread = await get(`/community/posts/${id}/comments`);
details[id] = { post: detail.post, comments: thread?.comments ?? [] };
comments += details[id].comments.length;
}

store.details = details;
await writeFile(file, JSON.stringify(store));
console.log(`mirrored ${Object.keys(details).length} posts and ${comments} comments`);
