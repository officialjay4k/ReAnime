/**
 * Load the threads captured by `scripts/fetch-reference-comments.mjs` into the
 * store.
 *
 * Imported rows keep the author inline (`author_snapshot`) instead of creating an
 * account: the people who wrote them never signed up here, and inventing 250 local
 * members would corrupt the member list, the leaderboard and the level maths. The
 * upstream id becomes `source_id`, so running the import twice adds nothing.
 *
 *   node --experimental-strip-types scripts/import-comments.ts .tmp/ref-comments/index.json
 */
import { db, save, flush, initStore } from '../src/lib/server/db.ts';

const path = process.argv[2] ?? '.tmp/ref-comments/index.json';

await initStore();
const store = db();

const threads = JSON.parse(await (await import('node:fs/promises')).readFile(path, 'utf8'));
const known = new Set(store.comments.map((c) => c.source_id).filter(Boolean));
const idOf = new Map<string, string>();

const target = (slug: string, episode: number) => `${slug}:${episode}`;

let added = 0;
let skipped = 0;

for (const thread of threads) {
	const key = target(thread.slug, thread.episode);
	for (const row of thread.comments) {
		if (!row?.id || !row.content) continue;
		if (known.has(row.id)) {
			skipped++;
			continue;
		}
		const parent = row.parentCommentId ? (idOf.get(row.parentCommentId) ?? null) : null;
		const id = `rc_${row.id}`;
		idOf.set(row.id, id);
		store.comments.push({
			id,
			target_type: 'episode',
			target_id: key,
			user_id: '',
			body: String(row.content),
			parent_id: parent,
			likes: Number(row.likes ?? 0),
			dislikes: Number(row.dislikes ?? 0),
			created_at: row.created_at ?? new Date().toISOString(),
			pinned: false,
			hidden: false,
			spoiler: false,
			source_id: row.id,
			author_snapshot: {
				username: String(row.author ?? 'deleted'),
				avatar: row.authorPfp ?? '',
				frame: row.authorFrame ?? '',
				plate: row.authorPlate ?? '',
				level: Number(row.author_level ?? 1),
				role: row.author_role ?? 'User'
			}
		});
		added++;
	}
}

if (added) {
	save();
	await flush();
}

console.log(`${added} imported, ${skipped} already present, ${store.comments.length} comments in the store`);
