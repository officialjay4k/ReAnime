// The catalogue stores the same cover three times, differing only by AniList's
// size segment in the path. Keep the stored one and derive the other two at
// load, which takes ~4.3 MB out of the snapshot and out of the Worker bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const path = 'data/search-catalog.json';
const doc = JSON.parse(readFileSync(path, 'utf8'));
const rows = doc.anime;
const swapped = (url, size) => url.replace('/cover/medium/', `/cover/${size}/`);

let trimmed = 0;
let kept = 0;
for (const row of rows) {
const cover = row.cover_image;
if (!cover || !cover.large) continue;
const derivable =
(cover.extra_large === swapped(cover.large, 'large') || cover.extra_large === cover.large) &&
(cover.medium === swapped(cover.large, 'small') || cover.medium === cover.large);
if (derivable) {
delete cover.extra_large;
delete cover.medium;
trimmed++;
} else {
kept++;
}
}

writeFileSync(path, JSON.stringify(doc));
const raw = readFileSync(path);
writeFileSync(`${path}.gz.b64`, gzipSync(raw, { level: 9 }).toString('base64'));
console.log(`cover variants trimmed on ${trimmed} rows, ${kept} kept as-is`);
console.log(`snapshot ${(raw.length / 1048576).toFixed(1)} MB -> ${(gzipSync(raw, { level: 9 }).length / 1048576).toFixed(2)} MB gzipped`);
