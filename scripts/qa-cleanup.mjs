/**
 * Removes everything the QA passes created: accounts whose username starts with
 * `qa-`/`qaui`, and the posts, comments, chat lines, tickets, messages, rooms,
 * lists and requests those accounts left behind.
 *
 *   pg_schema=cloudhub node scripts/qa-cleanup.mjs            # dry run
 *   pg_schema=cloudhub node scripts/qa-cleanup.mjs --apply
 *
 * Prints every row it would touch. Safe to run twice.
 */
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
const before = { ...Object.fromEntries(Object.entries(doc).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])) };

const isQaUser = (u) => /^(qa-|qaui)/i.test(String(u.username ?? ''));
const qa = new Set((doc.users ?? []).filter(isQaUser).map((u) => u.id));
console.log(`qa accounts: ${[...qa].map((id) => doc.users.find((u) => u.id === id)?.username).join(', ') || 'none'}`);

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

drop('users', 'users', (u) => qa.has(u.id), 'account');
drop('sessions', 'sessions', (s) => qa.has(s.user_id), 'session');
drop('posts', 'posts', (p) => qa.has(p.author_id ?? p.user_id), 'post');
drop('comments', 'comments', (c) => qa.has(c.user_id ?? c.author_id), 'comment');
drop('chat', 'chat', (c) => qa.has(c.user_id), 'chat line');
drop('tickets', 'tickets', (t) => qa.has(t.user_id), 'ticket');
drop('messages', 'messages', (m) => qa.has(m.from_id ?? m.sender_id), 'message');
drop('rooms', 'rooms', (r) => qa.has(r.host_id ?? r.owner_id), 'party');
drop('lists', 'lists', (l) => qa.has(l.user_id ?? l.owner_id), 'list');
drop('watchlist', 'watchlist', (w) => qa.has(w.user_id), 'watchlist row');
drop('progress', 'progress', (p) => qa.has(p.user_id), 'progress row');
drop('requests', 'requests', (r) => qa.has(r.user_id), 'request');
drop('friendships', 'friendships', (f) => qa.has(f.from_id) || qa.has(f.to_id) || qa.has(f.user_id), 'friendship');
drop('notifications', 'notifications', (n) => qa.has(n.user_id), 'notification');
drop('level_events', 'level_events', (l) => qa.has(l.user_id), 'level event');
drop('shop_claims', 'shop_claims', (s) => qa.has(s.user_id), 'shop claim');
drop('chat_reacts', 'chat_reacts', (r) => qa.has(r.user_id), 'chat reaction');
drop('comment_likes', 'comment_likes', (l) => qa.has(l.user_id), 'comment like');
drop('ratings', 'ratings', (r) => qa.has(r.user_id), 'rating');

console.log(hits.length ? hits.map((h) => '  ' + h).join('\n') : '  nothing to remove');

if (apply) {
	await pool.query(`update ${schema}.state set doc = $1, version = version + 1 where id = 'main'`, [doc]);
	const after = Object.fromEntries(Object.entries(doc).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));
	console.log('\ncounts', JSON.stringify({ before, after }, null, 1));
} else {
	console.log('\ndry run — pass --apply to write');
}
await pool.end();
