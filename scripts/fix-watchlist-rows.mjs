// Repairs the imported watchlist rows: collapses duplicates that point at the
// same title, fills titles that came through as raw AniList ids or slugs, and
// fills missing covers. Safe to run repeatedly.
import fs from 'node:fs';
import pg from 'pg';

// The site's catalogue is spread over three files; the 292-row one alone misses
// most slugs a migrated row can point at.
const load = (f) => {
try {
const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
return Array.isArray(raw) ? raw : raw.anime ?? raw.items ?? raw.results ?? [];
} catch {
return [];
}
};
const items = [
...load('data/catalog.json'),
...load('data/search-catalog.json'),
...load('data/v1-extra-anime.json')
].filter((a) => a?.anime_id);
const byAnilist = new Map(items.map((a) => [Number(a.anilist_id), a]));
const bySlug = new Map(items.map((a) => [String(a.anime_id), a]));

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const row = (await client.query("select doc from reanime.state where id='main'")).rows[0];
const doc = row.doc;

const RANK = { Completed: 6, Watching: 5, Rewatching: 4, Planning: 3, Paused: 2, Dropped: 1 };
const score = (w) => [
	RANK[w.status] ?? 0,
	Number(w.progress ?? 0),
	String(w.updated_at ?? '')
];

const better = (a, b) => {
	const [sa, pa, ua] = score(a);
	const [sb, pb, ub] = score(b);
	if (sa !== sb) return sa > sb ? a : b;
	if (pa !== pb) return pa > pb ? a : b;
	return ua > ub ? a : b;
};

const before = (doc.watchlist ?? []).length;
const groups = new Map();
for (const w of doc.watchlist ?? []) {
	const key = `${w.user_id}:${w.anilist_id ?? w.anime_id}`;
	const held = groups.get(key);
	groups.set(key, held ? better(held, w) : w);
}
let rows = [...groups.values()];

// Titles that are a bare id or a slug are not titles; AniList has the real ones.
const needsMeta = (w) => {
	const t = String(w.title ?? '').trim();
	return !t || /^\d+$/.test(t) || /^[a-z0-9]+(-[a-z0-9]+)+$/.test(t) || !w.image;
};
// Unmatched rows carry the AniList id in anime_id; that is still a real id.
for (const w of rows) {
if (!w.anilist_id && /^\d+$/.test(String(w.anime_id))) w.anilist_id = Number(w.anime_id);
}
const missing = [...new Set(rows.filter(needsMeta).map((w) => Number(w.anilist_id)).filter(Boolean))];
const meta = new Map();
for (let i = 0; i < missing.length; i += 50) {
	const batch = missing.slice(i, i + 50);
	const res = await fetch('https://graphql.anilist.co', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			query: `query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id title{romaji english} coverImage{extraLarge large}}}}`,
			variables: { ids: batch }
		})
	});
	const body = await res.json();
	for (const m of body?.data?.Page?.media ?? []) meta.set(m.id, m);
	await new Promise((r) => setTimeout(r, 900));
}

let retitled = 0;
let recovored = 0;
for (const w of rows) {
	const anime = byAnilist.get(Number(w.anilist_id)) ?? bySlug.get(String(w.anime_id));
	if (anime) {
		if (!w.anime_id || /^\d+$/.test(String(w.anime_id))) w.anime_id = anime.anime_id;
		const t = anime.title;
const title =
typeof t === 'string' ? t : t?.english || t?.romaji || t?.native || anime.title_romaji || '';
		if (title && needsMeta(w)) {
			w.title = title;
			retitled++;
		}
		if (!w.image && anime.cover_image) {
			w.image = anime.cover_image;
			recovored++;
		}
	}
	const m = meta.get(Number(w.anilist_id));
	if (m && needsMeta(w)) {
		const title = m.title?.english || m.title?.romaji;
		if (title && (!w.title || /^\d+$/.test(String(w.title)) || /^[a-z0-9]+(-[a-z0-9]+)+$/.test(String(w.title))))
			w.title = title;
		if (!w.image) w.image = m.coverImage?.extraLarge ?? m.coverImage?.large ?? '';
	}
}

doc.watchlist = rows;
await client.query(
	'update reanime.state set doc = $1::jsonb, version = version + 1, updated_at = now() where id = $2',
	[JSON.stringify(doc), 'main']
);
await client.end();
console.log(
	JSON.stringify({ before, after: rows.length, deduped: before - rows.length, retitled, recovored })
);
