// Builds data/filter-index.json: the tag/character/staff/studio vocabularies and
// which titles carry them, taken from the captured detail snapshot.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const snapshot = JSON.parse(gunzipSync(readFileSync('data/anime-detail.json.gz')).toString('utf8'));
const tags = new Set();
const characters = new Set();
const staff = new Set();
const studios = new Set();
const byAnime = {};

for (const [id, entry] of Object.entries(snapshot)) {
const anime = entry?.anime ?? entry;
if (!anime || typeof anime !== 'object') continue;
const row = {};
const add = (key, set, list) => {
const names = (list ?? []).map((x) => x?.name).filter(Boolean);
if (!names.length) return;
for (const name of names) set.add(name);
row[key] = names;
};
add('t', tags, anime.tags);
add('c', characters, anime.characters);
add('s', staff, anime.staff);
add('st', studios, anime.studios);
if (Object.keys(row).length) byAnime[id] = row;
}

const out = {
tags: [...tags].sort((a, b) => a.localeCompare(b)),
characters: [...characters].sort((a, b) => a.localeCompare(b)),
staff: [...staff].sort((a, b) => a.localeCompare(b)),
studios: [...studios].sort((a, b) => a.localeCompare(b)),
byAnime
};
writeFileSync('data/filter-index.json', JSON.stringify(out));
console.log(
`tags ${out.tags.length} characters ${out.characters.length} staff ${out.staff.length} studios ${out.studios.length} titles ${Object.keys(byAnime).length}`
);
