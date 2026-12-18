#!/usr/bin/env node
/**
 * Harvests reanime's public catalog index into data/catalog.json.
 *
 * `/api/v1/search?q=&limit=50&offset=N` answers anonymously and returns the
 * whole index (21k+ rows) newest-agnostic, so paging it mirrors every slug,
 * external id and card field the site serves.
 *
 *   node scripts/sync-catalog.mjs [--limit 50] [--pages N] [--resume]
 */
import { readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const i = args.indexOf(name);
	return i === -1 ? fallback : Number(args[i + 1]);
};

const LIMIT = flag('--limit', 50);
const PAGES = flag('--pages', Infinity);
const RESUME = args.includes('--resume');
const OUT = 'data/catalog-index.json';
const BASE = 'https://reanime.cz/api/v1/search';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(offset) {
	const url = `${BASE}?q=&limit=${LIMIT}&offset=${offset}`;
	for (let attempt = 0; attempt < 4; attempt++) {
		try {
			const res = await fetch(url, {
				headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.json();
		} catch (error) {
			if (attempt === 3) throw error;
			await sleep(1500 * (attempt + 1));
		}
	}
}

const existing = RESUME
	? JSON.parse(await readFile(OUT, 'utf8').catch(() => '{"items":[],"total":0}'))
	: { items: [], total: 0 };
const seen = new Set(existing.items.map((item) => item.anime_id));
const items = [...existing.items];

let total = existing.total;
let offset = items.length;
let pages = 0;

while (pages < PAGES) {
	const page = await fetchPage(offset);
	total = page.total ?? total;
	if (!page.results?.length) break;
	for (const row of page.results) if (!seen.has(row.anime_id)) (seen.add(row.anime_id), items.push(row));
	offset += LIMIT;
	pages += 1;
	if (pages % 20 === 0) {
		await writeFile(OUT, JSON.stringify({ synced_at: new Date().toISOString(), total, items }));
		console.log(`offset ${offset} / ${total}`);
	}
	await sleep(250);
	if (offset >= total) break;
}

await writeFile(OUT, JSON.stringify({ synced_at: new Date().toISOString(), total, items }));
console.log(`catalog ${items.length} / ${total}`);
