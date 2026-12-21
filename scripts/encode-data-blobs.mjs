// The serverless bundle only contains what the build imported, so the gzipped
// snapshots are inlined as base64 text. Re-run after replacing a snapshot.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const root = new URL('../data/', import.meta.url);
const files = [
	'anime-detail.json.gz',
	'anime-related.json.gz',
	'characters.json.gz',
	'episodes-full.json.gz',
	'episodes-meta.json.gz',
	'tag-membership.json.gz',
	'people-membership.json.gz',
	'tags.json.gz',
	'airing.json.gz'
];

for (const name of files) {
const src = new URL(name, root);
const out = new URL(`${name}.b64`, root);
if (!existsSync(src)) {
console.warn(`skip ${name} (missing)`);
continue;
}
const b64 = readFileSync(src).toString('base64');
writeFileSync(out, b64);
console.log(`${name} -> ${name}.b64 (${(b64.length / 1024).toFixed(0)} KB)`);
}
