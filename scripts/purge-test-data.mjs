#!/usr/bin/env node
/**
 * Remove probe and test leftovers from the live document.
 *
 * The store is one JSONB document, so a deleted account leaves its posts,
 * comments, rooms, XP awards and sessions behind as rows nobody owns. This walks
 * the document and drops two kinds of row:
 *
 *   1. rows owned by a probe account (a username with a test prefix), and
 *   2. rows whose owner no longer exists, which can only be such leftovers.
 *
 * Content is also matched on its own text, because probes wrote posts, comments
 * and rooms directly. Everything else is left alone, and `REANIME_KEEP` lists
 * usernames that are never treated as probes.
 *
 *   node scripts/purge-test-data.mjs            # dry run, prints what it finds
 *   node scripts/purge-test-data.mjs --apply    # writes the document back
 */
import { Client } from 'pg';

const apply = process.argv.includes('--apply');
// `--keep-only` inverts the rule: the document is a site for the accounts named in
// REANIME_KEEP, so any other row is a leftover whether or not its name looks like a
// probe. Used when a probe has already run against the live document.
const keepOnly = process.argv.includes('--keep-only');
const keep = new Set(
	(process.env.REANIME_KEEP ?? 'J5rdyn,owner')
		.split(',')
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean)
);

const TEST_USER = /^(pcheck|qaui|reg\d|perf|probe|qa[-_]|test[-_])/i;
const TEST_TEXT = /(^|\s)(probe|qa post|qa list|qa key|test post|test room)\b/i;

const OWNER_KEYS = [
	'user_id',
	'userId',
	'uid',
	'author_id',
	'authorId',
	'host_id',
	'hostId',
	'owner_id',
	'ownerId',
	'white_id',
	'black_id',
	'player_id',
	'playerId'
];

const PER_USER = [
	'progress',
	'watchlist',
	'level_events',
	'xp_awards',
	'aura_awards',
	'sessions',
	'shop_claims',
	'notifications',
	'friendships',
	'messages',
	'lists',
	'votes',
	'chess_games',
	'chess_tables',
	'room_members',
	'watch_sessions'
];

if (!process.env.DATABASE_URL) {
	console.error('DATABASE_URL is not set');
	process.exit(2);
}
const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete('sslmode');

const client = new Client({
	connectionString: url.toString(),
	ssl: { rejectUnauthorized: false },
	application_name: 'reanime-purge'
});
await client.connect();

const {
	rows: [row]
} = await client.query(`select doc, version from reanime.state where id = 'main'`);
if (!row) {
	console.error('no document');
	process.exit(1);
}

const doc = row.doc;
const before = Object.fromEntries(
	Object.entries(doc)
		.filter(([, v]) => Array.isArray(v))
		.map(([k, v]) => [k, v.length])
);

const users = Array.isArray(doc.users) ? doc.users : [];
const testUsers = users.filter((u) => {
	const name = String(u.username ?? '').toLowerCase();
	if (keep.has(name)) return false;
	return keepOnly || TEST_USER.test(name);
});
const survivors = new Set(users.filter((u) => !testUsers.includes(u)).map((u) => String(u.id)));

const ownerOf = (item) => {
	for (const key of OWNER_KEYS) {
		if (item && typeof item === 'object' && item[key]) return String(item[key]);
	}
	return null;
};
const orphan = (item) => {
	const owner = ownerOf(item);
	return owner !== null && !survivors.has(owner);
};

const removed = { users: testUsers.map((u) => u.username) };

doc.users = users.filter((u) => survivors.has(String(u.id)));

// Posts and comments can name their author in text as well as by id.
for (const [key, field] of [
	['posts', 'title'],
	['comments', 'body'],
	['lists', 'name']
]) {
	if (!Array.isArray(doc[key])) continue;
	const kept = doc[key].filter((item) => {
		const text = String(item?.[field] ?? '');
		return !(TEST_TEXT.test(text) || orphan(item));
	});
	removed[key] = doc[key].length - kept.length;
	doc[key] = kept;
}

if (Array.isArray(doc.rooms)) {
	const kept = doc.rooms.filter(
		(room) => !(TEST_TEXT.test(String(room?.name ?? '')) || orphan(room))
	);
	removed.rooms = doc.rooms.length - kept.length;
	doc.rooms = kept;
}

for (const key of PER_USER) {
	if (!Array.isArray(doc[key])) continue;
	const kept = doc[key].filter((item) => !orphan(item));
	removed[key] = doc[key].length - kept.length;
	doc[key] = kept;
}

const after = Object.fromEntries(
	Object.entries(doc)
		.filter(([, v]) => Array.isArray(v))
		.map(([k, v]) => [k, v.length])
);

console.log(
	'test accounts:',
	testUsers.map((u) => `${u.username} (${u.email ?? 'no email'})`).join(', ') || 'none'
);
for (const [key, n] of Object.entries(removed)) {
	if (key === 'users') continue;
	if (n) console.log(`${key}: ${before[key]} -> ${after[key]} (removed ${n})`);
}
console.log('users:', before.users, '->', after.users);

if (!apply) {
	console.log('\ndry run: pass --apply to write the document back');
} else {
	const { rowCount } = await client.query(
		`update reanime.state set doc = $1::jsonb, version = version + 1, updated_at = now()
     where id = 'main' and version = $2`,
		[JSON.stringify(doc), row.version]
	);
	console.log(
		rowCount
			? `\nwritten, version ${row.version} -> ${Number(row.version) + 1}`
			: '\nwrite lost a race, run again'
	);
}

await client.end();
