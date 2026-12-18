/**
 * Mirrors the anime-request queue.
 *
 * `GET /api/v1/requests` needs a session, but `/requests` server-renders the
 * whole page payload (counters plus 24 rows) into `__data.json`, so the four
 * sort orders are read from there and unflattened with devalue.
 */
import { writeFile } from 'node:fs/promises';
import { unflatten } from 'devalue';

const sorts = ['count', 'recent', 'oldest', 'az'];
const out = { pending: 0, titles: 0, tabs: {} };

for (const sort of sorts) {
const res = await fetch(`https://reanime.cz/requests/__data.json?sort=${sort}`, {
headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' }
});
if (!res.ok) {
console.log(`${sort}: HTTP ${res.status}`);
continue;
}
const body = await res.json();
const data = unflatten(body.nodes.at(-1).data);
const initial = data.initial ?? data;
out.pending = initial.pending_total ?? out.pending;
out.titles = initial.anime_count ?? out.titles;
out.tabs[sort] = (initial.requests ?? []).map((row) => ({
anime_id: row.anime_id,
slug: row.slug,
title: row.title,
title_romaji: row.title_romaji,
cover: row.cover,
banner: row.banner ?? null,
anilist_id: row.anilist_id,
pending: row.pending,
rank: row.rank,
first_requested_at: row.first_requested_at,
last_requested_at: row.last_requested_at
}));
console.log(`${sort}: ${out.tabs[sort].length} rows`);
}

await writeFile('data/requests.json', JSON.stringify(out));
console.log(`pending ${out.pending} across ${out.titles} titles`);
