import fs from 'node:fs';

const path = 'data/catalog.json';
const raw = JSON.parse(fs.readFileSync(path, 'utf8'));
const items = Array.isArray(raw) ? raw : raw.anime ?? raw.items;
const ids = [...new Set(items.map((a) => a.anilist_id).filter(Boolean))];
console.log('titles', items.length, 'with anilist id', ids.length);

const query = `query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id trailer{id site thumbnail}}}}`;
const found = new Map();
for (let i = 0; i < ids.length; i += 50) {
const batch = ids.slice(i, i + 50);
const res = await fetch('https://graphql.anilist.co', {
method: 'POST',
headers: { 'content-type': 'application/json' },
body: JSON.stringify({ query, variables: { ids: batch } })
});
const body = await res.json();
if (!body?.data) {
console.error('batch failed', i, JSON.stringify(body).slice(0, 160));
continue;
}
for (const m of body.data.Page.media) if (m.trailer?.id) found.set(m.id, m.trailer);
console.log('batch', i, 'trailers so far', found.size);
await new Promise((r) => setTimeout(r, 1200));
}

let patched = 0;
for (const a of items) {
const t = found.get(a.anilist_id);
if (t) {
a.trailer = { id: String(t.id), site: String(t.site ?? ''), thumbnail: String(t.thumbnail ?? '') };
patched++;
} else if (!a.trailer) {
a.trailer = { id: '', site: '', thumbnail: '' };
}
}
fs.writeFileSync(path, JSON.stringify(raw, null, '\t'));
console.log('patched', patched, 'of', items.length);
