// Pulls the real CloudHub data out of Supabase and into the document the site
// reads. Idempotent: every collection is merged by id, so a second run changes
// nothing. Run with DATABASE_URL and SUPABASE_ACCESS_TOKEN set.
import fs from 'node:fs';
import pg from 'pg';

const REF = process.env.CLOUDHUB_SUPABASE_REF ?? 'xddljjtxbssmyyzvhxcm';
const TOK = process.env.SUPABASE_ACCESS_TOKEN;

async function supa(sql) {
	const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${TOK}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ query: sql })
	});
	const body = await res.json();
	if (!res.ok) throw new Error(`supabase: ${JSON.stringify(body).slice(0, 200)}`);
	return body;
}

const catalog = JSON.parse(fs.readFileSync('data/catalog.json', 'utf8'));
const items = Array.isArray(catalog) ? catalog : catalog.anime ?? catalog.items;
const byAnilist = new Map(items.map((a) => [Number(a.anilist_id), a]));

// The store spells these capitalised; Supabase stores them lowercase, and the
// profile counts match on the exact string.
const STATUS = {
completed: 'Completed',
watching: 'Watching',
rewatching: 'Rewatching',
plan: 'Planning',
planning: 'Planning',
paused: 'Paused',
on_hold: 'Paused',
dropped: 'Dropped'
};
const statusOf = (s) => STATUS[String(s ?? '').toLowerCase()] ?? 'Watching';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const row = (await client.query("select doc, version from reanime.state where id='main'")).rows[0];
const doc = row.doc;
const version = Number(row.version);

const stats = {};
const bump = (k, n = 1) => (stats[k] = (stats[k] ?? 0) + n);

// --- profiles -> users -------------------------------------------------------
const profiles = await supa(
	`select id, username, display_name, bio, avatar_url, banner_url, is_admin, created_at, last_seen, theme, status from public.profiles`
);
doc.users ??= [];
for (const p of profiles) {
	const found = doc.users.find((u) => u.id === p.id);
	const base = {
		id: p.id,
		username: p.username,
		display_name: p.display_name ?? p.username,
		bio: p.bio ?? '',
		pfp: p.avatar_url ?? '',
		banner: p.banner_url ?? '',
		role: p.is_admin ? 'Admin' : 'User',
		created_at: p.created_at,
		last_seen: p.last_seen
	};
	if (found) Object.assign(found, base);
	else
		doc.users.push({
			...base,
			xp: 0,
			level: 1,
			shards: 0,
			selenite: 0,
			streak: 0,
			badges: [],
			settings: {},
			password: null
		});
	bump('users');
}

// --- watchlist -> watchlist --------------------------------------------------
const wl = await supa(
	`select id, user_id, anilist_id, title, image, status, progress_ep, score, updated_at, progress_time, duration, finished_at from public.watchlist`
);
doc.watchlist ??= [];
for (const w of wl) {
	const anime = byAnilist.get(Number(w.anilist_id));
	const entry = {
		id: w.id,
		user_id: w.user_id,
		anime_id: anime?.anime_id ?? String(w.anilist_id),
		anilist_id: w.anilist_id,
		title: w.title ?? anime?.title ?? '',
		image: w.image ?? anime?.cover_image ?? '',
		status: statusOf(w.status),
		folder: statusOf(w.status),
		progress: Number(w.progress_ep ?? 0),
		score: Number(w.score ?? 0),
		current_time: Number(w.progress_time ?? 0),
		duration: Number(w.duration ?? 0),
		updated_at: w.updated_at,
		finished_at: w.finished_at
	};
	const at = doc.watchlist.findIndex((x) => x.id === w.id);
	if (at >= 0) doc.watchlist[at] = { ...doc.watchlist[at], ...entry };
	else doc.watchlist.push(entry);
	bump('watchlist');
}

// --- friendships -> friendships ---------------------------------------------
const fr = await supa(`select id, user_id, friend_id, status, created_at from public.friendships`);
doc.friendships ??= [];
for (const f of fr) {
	const entry = {
		id: f.id,
		from_id: f.user_id,
		to_id: f.friend_id,
		status: f.status ?? 'accepted',
		created_at: f.created_at
	};
	const at = doc.friendships.findIndex((x) => x.id === f.id);
	if (at >= 0) doc.friendships[at] = { ...doc.friendships[at], ...entry };
	else doc.friendships.push(entry);
	bump('friendships');
}

// --- ownership -> shop_claims ------------------------------------------------
doc.shop_claims ??= [];
for (const c of await supa(`select user_id, item_id, purchased_at from public.catalog_ownership`)) {
	if (!doc.shop_claims.some((x) => x.user_id === c.user_id && x.item_id === c.item_id))
		doc.shop_claims.push({ user_id: c.user_id, item_id: c.item_id, created_at: c.purchased_at });
	bump('shop_claims');
}
for (const t of await supa(`select user_id, title_id, granted_at from public.title_ownership`)) {
	if (!doc.shop_claims.some((x) => x.user_id === t.user_id && x.item_id === t.title_id))
		doc.shop_claims.push({ user_id: t.user_id, item_id: t.title_id, created_at: t.granted_at });
	bump('shop_claims');
}

// --- comments ----------------------------------------------------------------
const cols = (
	await supa(
		`select column_name from information_schema.columns where table_schema='public' and table_name='comments' order by ordinal_position`
	)
).map((r) => r.column_name);
const pick = (r, names) => names.map((n) => r[n]).find((v) => v !== undefined && v !== null);
const comments = await supa(`select * from public.comments`);
doc.comments ??= [];
for (const c of comments) {
	const entry = {
		id: pick(c, ['id']),
		user_id: pick(c, ['user_id', 'author_id']),
		anime_id: pick(c, ['anime_id', 'title_id', 'target_id']) ?? '',
		episode_id: pick(c, ['episode_id', 'episode']) ?? '',
		body: pick(c, ['body', 'content', 'text', 'message']) ?? '',
		created_at: pick(c, ['created_at', 'updated_at']),
		parent_id: pick(c, ['parent_id', 'reply_to']) ?? null
	};
	if (!entry.id || !entry.user_id) continue;
	const at = doc.comments.findIndex((x) => x.id === entry.id);
	if (at >= 0) doc.comments[at] = { ...doc.comments[at], ...entry };
	else doc.comments.push(entry);
	bump('comments');
}
if (cols.length) stats.comment_columns = cols.join(',');

// --- follows -----------------------------------------------------------------
try {
	const fl = await supa(`select * from public.follows`);
	doc.follows ??= [];
	for (const f of fl) {
		const entry = {
			user_id: pick(f, ['user_id', 'follower_id']),
			target_id: pick(f, ['target_id', 'following_id', 'followed_id']),
			created_at: pick(f, ['created_at'])
		};
		if (!entry.user_id || !entry.target_id) continue;
		if (!doc.follows.some((x) => x.user_id === entry.user_id && x.target_id === entry.target_id))
			doc.follows.push(entry);
		bump('follows');
	}
} catch (e) {
	stats.follows_error = e.message.slice(0, 80);
}

await client.query(
	'update reanime.state set doc = $1::jsonb, version = version + 1, updated_at = now() where id = $2',
	[JSON.stringify(doc), 'main']
);
await client.end();

console.log(JSON.stringify({ ...stats, fromVersion: version, docKb: Math.round(JSON.stringify(doc).length / 1024) }));
