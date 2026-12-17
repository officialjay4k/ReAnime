// Mirror the public community feed so the app shows the site's real posts and
// counts instead of placeholders. Re-run to refresh the snapshot.
import { writeFileSync } from 'node:fs';

const BASE = 'https://reanime.cz/api/v1/community/posts';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36';

const fetchFeed = async (sort, page) => {
const res = await fetch(`${BASE}?sort=${sort}&page=${page}`, { headers: { 'user-agent': UA } });
if (!res.ok) throw new Error(`${sort}/${page} -> ${res.status}`);
return res.json();
};

const posts = new Map();

// The home page's "Top Posts" block is the pinned set, which the feed pages do
// not include, and its bodies are truncated there, so read each one in full.
const top = await fetch('https://reanime.cz/api/v1/community/top-posts?limit=6', {
	headers: { 'user-agent': UA }
}).then((r) => r.json());
for (const p of top.posts ?? []) {
	const detail = await fetch(`${BASE}/${p.id}`, { headers: { 'user-agent': UA } }).then((r) => r.json());
	posts.set(p.id, { ...p, ...(detail.post ?? {}), pinned: true });
	await new Promise((r) => setTimeout(r, 300));
}
for (const [sort, pages] of [['new', [1, 2, 3]], ['top', [1, 2]], ['hot', [1, 2]]]) {
for (const page of pages) {
const body = await fetchFeed(sort, page);
for (const p of body.posts ?? []) if (!posts.has(p.id)) posts.set(p.id, p);
await new Promise((r) => setTimeout(r, 400));
}
}

const toRow = (p, extra = {}) => ({
id: p.id,
title: p.title,
content: p.content ?? '',
category: p.category ?? 'General',
category_id: Number(p.category_id ?? 1),
flair: p.flair ?? '',
author: p.author,
author_id: p.author_id,
author_display_name: p.author_display_name ?? p.author,
author_avatar: p.author_avatar ?? '',
author_frame: p.author_frame ?? '',
author_plate: p.author_plate ?? '',
author_aura: p.author_aura ?? '',
author_level: p.author_level ?? '',
votes: Number(p.votes ?? 0),
comments: Number(p.comments ?? 0),
views: Number(p.views ?? 0),
created_at: p.created_at,
time: p.time ?? '',
pinned: p.pinned === true || p.pinned === 'True',
locked: p.locked === true || p.locked === 'True',
spoiler: p.spoiler === true || p.spoiler === 'True',
slug: p.slug ?? '',
images: Array.isArray(p.images) ? p.images : [],
poll: p.poll ?? null,
...extra
});

const topRows = (top.posts ?? []).map((p, i) => toRow(posts.get(p.id) ?? p, { top_order: i + 1, pinned: false }));
const topIds = new Set(topRows.map((r) => r.id));
const feedRows = [...posts.values()]
.filter((p) => !topIds.has(p.id))
.map((p) => toRow(p))
.sort((a, b) => (b.votes - a.votes) || (b.comments - a.comments));

writeFileSync(
new URL('../data/community-posts.json', import.meta.url),
JSON.stringify({ captured_at: new Date().toISOString(), top: topRows, posts: feedRows }, null, 1)
);
console.log(`mirrored ${topRows.length} top + ${feedRows.length} feed posts`);
