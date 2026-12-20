/**
 * Records the artwork each article resolved to, so the deployed Worker — whose
 * publisher fetches are blocked often enough that og:image comes back empty —
 * still paints the same covers the local run saw.
 */
import { writeFileSync } from 'node:fs';

const base = process.env.SNAPSHOT_URL ?? 'http://127.0.0.1:12003';
const res = await fetch(`${base}/api/v1/news?limit=200`);
if (!res.ok) throw new Error(`news API answered ${res.status}`);
const { data } = await res.json();

const map = {};
for (const article of data ?? []) {
        if (article.image) map[article.slug] = article.image;
}
const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync('data/news-images.json', `${JSON.stringify(sorted, null, '\t')}\n`);
console.log(`recorded ${Object.keys(sorted).length} covers from ${data.length} articles`);
