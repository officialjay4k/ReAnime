#!/usr/bin/env node
/**
 * Puts back the rows the v1 document still holds and v2 never received.
 *
 * The v1 site kept its whole world in `cloudhub.state`; v2 keeps its own in
 * `reanime.state`. The import that created the second document carried the
 * accounts, comments and play progress, but not the rest of a member's page:
 * the watchlist, the level-up feed, the shop claims, the invites, the votes.
 * Those rows are still in the old document, owned by accounts that still exist,
 * so this copies them across, remapping v1 ids onto the v2 ids of the same
 * people.
 *
 * Two things are rebuilt rather than copied, because no document holds them:
 * a watchlist row for a member who has play progress and no entry for that
 * show, and the same row for the house account, whose profile the import
 * dropped entirely. Both are derived from that member's own `progress` rows —
 * nothing is invented, and the script says how many of each it made.
 *
 *   node scripts/restore-v1-state.mjs            # plan only
 *   node scripts/restore-v1-state.mjs --apply    # write, after a backup row
 */
import pg from 'pg';

const APPLY = process.argv.includes('--apply');
const LIVE = 'reanime.state';
const V1 = 'cloudhub.state';
const BACKUP = 'reanime.state_backup_restore';

/** Collections whose rows belong to one member and survive a remap. */
const USER_SCOPED = [
	'watchlist',
	'posts',
	'comments',
	'progress',
	'level_events',
	'notifications',
	'votes',
	'invites',
	'sessions',
	'shop_claims',
	'tickets',
	'messages',
	'friendships',
	'news_views',
	'aura_awards',
	'xp_awards'
];

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

const idOf = (row) => row.id ?? row.key ?? null;
const stamp = () => new Date().toISOString();

async function loadDoc(table) {
	const { rows } = await client.query(`select doc, version from ${table} where id = 'main'`);
	if (!rows.length) throw new Error(`${table} has no main row`);
	return { doc: rows[0].doc, version: rows[0].version };
}

/** v1 account -> v2 account, matched on the address a person signs in with. */
function mapUsers(v1, live) {
	const byEmail = new Map();
	for (const user of live.users ?? []) if (user.email) byEmail.set(user.email.toLowerCase(), user);
	const pairs = [];
	const missing = [];
	for (const old of v1.users ?? []) {
		const match = old.email ? byEmail.get(old.email.toLowerCase()) : null;
		if (match) pairs.push({ from: old.id, to: match.id, name: match.username });
		else missing.push(old);
	}
	return { pairs, missing };
}

function mergeRows(target, incoming, { remap, seen }) {
	let added = 0;
	for (const row of incoming) {
		const copy = { ...row, user_id: remap.get(row.user_id) };
		const key = idOf(copy) ? `id:${idOf(copy)}` : `pair:${copy.user_id}:${copy.anime_id ?? copy.created_at ?? ''}`;
		if (seen.has(key)) continue;
		seen.add(key);
		target.push(copy);
		added += 1;
	}
	return added;
}

/**
 * A member's own playback says which shows are on their list and how far in
 * they are: one entry per show, the episodes they finished, the first and last
 * time they touched it.
 */
function backfillFromProgress(live) {
	const byPair = new Map();
	for (const row of live.progress ?? []) {
		if (!row?.user_id || !row?.anime_id) continue;
		const key = `${row.user_id}:${row.anime_id}`;
		const at = row.updated_at ?? stamp();
		const entry = byPair.get(key);
		if (!entry) byPair.set(key, { user_id: row.user_id, anime_id: row.anime_id, episodes: new Set([row.episode_id]), first: at, last: at });
		else {
			entry.episodes.add(row.episode_id);
			if (at < entry.first) entry.first = at;
			if (at > entry.last) entry.last = at;
		}
	}
	const have = new Set((live.watchlist ?? []).map((w) => `${w.user_id}:${w.anime_id}`));
	const rows = [];
	for (const [key, entry] of byPair) {
		if (have.has(key)) continue;
		rows.push({
			user_id: entry.user_id,
			anime_id: entry.anime_id,
			status: 'WATCHING',
			score: 0,
			progress: entry.episodes.size,
			rewatch_count: 0,
			notes: '',
			is_private: false,
			added_at: entry.first,
			updated_at: entry.last
		});
	}
	return rows;
}

async function main() {
	await client.connect();
	const live = await loadDoc(LIVE);
	const v1 = await loadDoc(V1);
	const { pairs, missing } = mapUsers(v1.doc, live.doc);

	const remap = new Map(pairs.map((p) => [p.from, p.to]));
	const liveIds = new Set((live.doc.users ?? []).map((u) => u.id));

	const report = { users: [], restored: {}, missingProfiles: missing.map((u) => u.username ?? u.name ?? u.id), backfilled: 0 };

	for (const pair of pairs) {
		const own = (row) => row.user_id === pair.from;
		const counts = {};
		for (const name of USER_SCOPED) {
			const incoming = (v1.doc[name] ?? []).filter(own);
			if (!incoming.length) continue;
			const target = (live.doc[name] ??= []);
			const seen = new Set(
				target.filter((row) => row.user_id === pair.to).map((row) => (idOf(row) ? `id:${idOf(row)}` : `pair:${row.user_id}:${row.anime_id ?? row.created_at ?? ''}`))
			);
			const added = mergeRows(target, incoming, { remap, seen });
			if (added) counts[name] = added;
		}
		if (Object.keys(counts).length) report.users.push({ from: pair.from, to: pair.to, name: pair.name, ...counts });
	}

	// The house account: the import dropped the profile, so the row it kept in
	// every collection had no owner to belong to.
	for (const old of missing) {
		if (liveIds.has(old.id)) continue;
		live.doc.users.push(old);
		liveIds.add(old.id);
		report.restored.houseAccount = old.username ?? old.name ?? old.id;
		const local = new Map([[old.id, old.id]]);
		for (const name of USER_SCOPED) {
			const incoming = (v1.doc[name] ?? []).filter((row) => row.user_id === old.id);
			if (!incoming.length) continue;
			const target = (live.doc[name] ??= []);
			const seen = new Set(target.filter((row) => row.user_id === old.id).map((row) => (idOf(row) ? `id:${idOf(row)}` : `pair:${row.user_id}:${row.anime_id ?? row.created_at ?? ''}`)));
			const added = mergeRows(target, incoming, { remap: local, seen });
			if (added) report.restored[name] = added;
		}
	}

	const backfill = backfillFromProgress(live.doc);
	live.doc.watchlist = [...(live.doc.watchlist ?? []), ...backfill];
	report.backfilled = backfill.length;

	console.log(JSON.stringify(report, null, 1));
	const summary = Object.fromEntries(
		Object.entries(live.doc)
			.filter(([, value]) => Array.isArray(value))
			.map(([key, value]) => [key, value.length])
	);
	console.log('resulting counts:', JSON.stringify(summary));

	if (!APPLY) {
		console.log('\nplan only — rerun with --apply to write');
		await client.end();
		return;
	}

	await client.query(
		`create table if not exists ${BACKUP} (id text primary key, doc jsonb not null, version bigint, updated_at timestamptz default now())`
	);
	const label = `main@${live.version}+${Date.now()}`;
	await client.query(`insert into ${BACKUP} (id, doc, version) values ($1, $2, $3)`, [label, live.doc === null ? null : live.doc, live.version]);
	console.log(`\nbackup row: ${BACKUP}.${label}`);

	const written = await client.query(`update ${LIVE} set doc = $1::jsonb, version = version + 1, updated_at = now() where id = 'main' and version = $2`, [
		JSON.stringify(live.doc),
		live.version
	]);
	console.log(`updated rows: ${written.rowCount}`);
	await client.end();
}

main().catch(async (error) => {
	console.error(error);
	await client.end().catch(() => {});
	process.exit(1);
});
