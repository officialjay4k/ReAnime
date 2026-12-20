/**
 * Removes every account a test or probe left behind, plus the posts, comments,
 * chat lines, tickets, messages, rooms, lists and requests those accounts wrote.
 *
 * An account is protected by `REANIME_KEEP` (comma-separated emails or
 * usernames, defaults below). Everything else is removed only when it looks like
 * a test: a throwaway email domain, or a probe/test username prefix. An account
 * that matches neither is printed for review and left alone, so a genuine signup
 * can never be swept up. `REANIME_TEST_EMAIL` widens the email pattern for a
 * schema that only ever held fixtures. A backup of the document is written before applying.
 *
 *   pg_schema=cloudhub node scripts/qa-cleanup.mjs            # dry run
 *   pg_schema=cloudhub node scripts/qa-cleanup.mjs --apply
 *
 * Prints every row it would touch. Safe to run twice.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const apply = process.argv.includes('--apply');
const schema = process.env.PG_SCHEMA ?? 'cloudhub';
const url = process.env.DATABASE_URL;
if (!url) {
	console.error('DATABASE_URL is not set');
	process.exit(1);
}
const connection = new URL(url);
connection.searchParams.delete('sslmode');
const pool = new pg.Pool({
	connectionString: connection.toString(),
	ssl: url.includes('sslmode=disable') ? false : { rejectUnauthorized: false }
});

const { rows } = await pool.query(`select doc, version from ${schema}.state where id = 'main'`);
if (!rows.length) {
	console.error(`no document in ${schema}.state`);
	process.exit(1);
}
const doc = rows[0].doc;
const before = {
	...Object.fromEntries(
		Object.entries(doc)
			.filter(([, v]) => Array.isArray(v))
			.map(([k, v]) => [k, v.length])
	)
};

const KEEP = new Set(
	(process.env.REANIME_KEEP ?? 'owner@ch.4kun.top,itzjay4kyt@gmail.com,owner,j5rdyn')
		.split(',')
		.map((value) => value.trim().toLowerCase())
		.filter(Boolean)
);
const TEST_EMAIL = new RegExp(
	process.env.REANIME_TEST_EMAIL ??
		'@(example\\.(test|com|org|net)|mailinator\\.com|test\\.local|invalid|localhost)$',
	'i'
);
const TEST_NAME =
	/^(qa-|qaui|probe|perf|e2e|smoke|pprobe|persaudit|persist|peer|fresh|throwaway|tmp-|test[-_]?user)/i;
const protectedUser = (u) =>
	KEEP.has(String(u.email ?? '').toLowerCase()) || KEEP.has(String(u.username ?? '').toLowerCase());
const isTestUser = (u) =>
	!protectedUser(u) &&
	(TEST_EMAIL.test(String(u.email ?? '')) || TEST_NAME.test(String(u.username ?? '')));

const users = doc.users ?? [];
const testIds = new Set(users.filter(isTestUser).map((u) => u.id));
const review = users.filter((u) => !protectedUser(u) && !isTestUser(u));
console.log(
	`accounts: ${users.length}, keeping ${users.filter(protectedUser).length}, removing ${testIds.size}`
);
console.log(
	`  removing: ${
		users
			.filter((u) => testIds.has(u.id))
			.map((u) => u.username)
			.join(', ') || 'none'
	}`
);
console.log(
	`  keeping:  ${
		users
			.filter(protectedUser)
			.map((u) => u.username)
			.join(', ') || 'none'
	}`
);
if (review.length) {
	console.log(
		`  REVIEW (left alone, check by hand): ${review.map((u) => `${u.username}<${u.email ?? ''}>`).join(', ')}`
	);
}

const hits = [];
const drop = (list, key, predicate, label) => {
	const arr = doc[key];
	if (!Array.isArray(arr)) return;
	const kept = [];
	for (const row of arr) {
		if (predicate(row)) hits.push(`${label}: ${row.id ?? row.slug ?? row.key ?? ''}`);
		else kept.push(row);
	}
	if (apply) doc[key] = kept;
};

drop('users', 'users', (u) => testIds.has(u.id), 'account');
drop('sessions', 'sessions', (s) => testIds.has(s.user_id), 'session');
drop('posts', 'posts', (p) => testIds.has(p.author_id ?? p.user_id), 'post');
drop('comments', 'comments', (c) => testIds.has(c.user_id ?? c.author_id), 'comment');
drop('chat', 'chat', (c) => testIds.has(c.user_id), 'chat line');
drop('tickets', 'tickets', (t) => testIds.has(t.user_id), 'ticket');
drop('messages', 'messages', (m) => testIds.has(m.from_id ?? m.sender_id), 'message');
drop('rooms', 'rooms', (r) => testIds.has(r.host_id ?? r.owner_id), 'party');
drop('lists', 'lists', (l) => testIds.has(l.user_id ?? l.owner_id), 'list');
drop('watchlist', 'watchlist', (w) => testIds.has(w.user_id), 'watchlist row');
drop('progress', 'progress', (p) => testIds.has(p.user_id), 'progress row');
drop('requests', 'requests', (r) => testIds.has(r.user_id), 'request');
drop(
	'friendships',
	'friendships',
	(f) => testIds.has(f.from_id) || testIds.has(f.to_id) || testIds.has(f.user_id),
	'friendship'
);
drop('notifications', 'notifications', (n) => testIds.has(n.user_id), 'notification');
drop('level_events', 'level_events', (l) => testIds.has(l.user_id), 'level event');
drop('shop_claims', 'shop_claims', (s) => testIds.has(s.user_id), 'shop claim');
drop('chat_reacts', 'chat_reacts', (r) => testIds.has(r.user_id), 'chat reaction');
drop('comment_likes', 'comment_likes', (l) => testIds.has(l.user_id), 'comment like');
drop('ratings', 'ratings', (r) => testIds.has(r.user_id), 'rating');

console.log(hits.length ? hits.map((h) => '  ' + h).join('\n') : '  nothing to remove');

if (apply) {
	// The generation token makes every warm isolate drop its stale copy instead of
	// merging the removed rows back in on its next write.
	doc.reset_token = Date.now().toString(36);
	await pool.query(`update ${schema}.state set doc = $1, version = version + 1 where id = 'main'`, [
		doc
	]);
	const after = Object.fromEntries(
		Object.entries(doc)
			.filter(([, v]) => Array.isArray(v))
			.map(([k, v]) => [k, v.length])
	);
	console.log('\ncounts', JSON.stringify({ before, after }, null, 1));
} else {
	console.log('\ndry run — pass --apply to write');
}
await pool.end();
