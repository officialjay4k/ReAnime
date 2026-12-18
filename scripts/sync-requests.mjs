/**
 * Mirrors the anime-request queue.
 *
 * `/requests` server-renders its first page into `__data.json`, and every
 * further page comes from the public `GET /api/v1/requests/browse` endpoint
 * (page, q, sort). Both are captured here so the local queue can page without
 * touching upstream at runtime.
 */
import { writeFile } from 'node:fs/promises';
import { unflatten } from 'devalue';

const sorts = ['count', 'newest', 'oldest', 'az'];
const PAGES = 8;
const out = { pending: 0, titles: 0, tabs: {} };

const row = (r) => ({
anime_id: r.anime_id,
slug: r.slug,
title: r.title,
title_romaji: r.title_romaji,
cover: r.cover,
banner: r.banner ?? null,
anilist_id: r.anilist_id,
pending: r.pending,
rank: r.rank,
first_requested_at: r.first_requested_at,
last_requested_at: r.last_requested_at
});

for (const sort of sorts) {
out.tabs[sort] = [];
for (let page = 1; page <= PAGES; page++) {
const url = `https://reanime.cz/api/v1/requests/browse?page=${page}${
sort === 'count' ? '' : `&sort=${sort}`
}`;
const res = await fetch(url, { headers: { accept: 'application/json' } });
if (!res.ok) {
console.log(`${sort} p${page}: HTTP ${res.status}`);
break;
}
const body = await res.json();
out.pending = body.pending_total ?? out.pending;
out.titles = body.anime_count ?? out.titles;
out.tabs[sort].push((body.requests ?? []).map(row));
console.log(`${sort} p${page}: ${body.requests?.length ?? 0} rows, more=${body.has_more}`);
if (!body.has_more) break;
}
}

await writeFile('data/requests.json', JSON.stringify(out));
console.log(`pending ${out.pending} across ${out.titles} titles`);
