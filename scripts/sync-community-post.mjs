#!/usr/bin/env node
/**
 * Mirrors one community thread (post + first comment page) by slug or id into
 * `data/community.json`, so rail links resolve without a live upstream call.
 *
 *   node scripts/sync-community-post.mjs <slug-or-id> [more...]
 */
import { readFile, writeFile } from 'node:fs/promises';

const FILE = 'data/community.json';
const BASE = 'https://reanime.cz/api/v1/community/posts';

const get = async (path) => {
	for (let attempt = 0; attempt < 4; attempt++) {
		try {
			const res = await fetch(`${BASE}/${path}`, {
				headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.json();
		} catch (error) {
			if (attempt === 3) throw error;
			await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
		}
	}
};

const store = JSON.parse(await readFile(FILE, 'utf8'));
store.details ??= {};

for (const key of process.argv.slice(2)) {
	const detail = await get(encodeURIComponent(key));
	const post = detail.post ?? detail;
	const comments = detail.comments ?? [];
	store.details[post.id] = { post, comments, synced_at: new Date().toISOString() };
	console.log(`${post.id} ${post.slug ?? key} ${comments.length} comments`);
}

await writeFile(FILE, JSON.stringify(store, null, 1));
