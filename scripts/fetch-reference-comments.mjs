#!/usr/bin/env node
/**
 * Pull the reference site's episode threads into `.tmp/ref-comments/` so
 * `scripts/import-comments.ts` can load them into the store.
 *
 * The comments endpoint is public, but the page also needs the site's own boot
 * state to look like a real viewer, so the fetch runs inside a logged-in tab.
 *
 *   node scripts/fetch-reference-comments.mjs the-apothecary-diaries-season-3-nkpfux 1
 *   node scripts/fetch-reference-comments.mjs --list slugs.txt --episodes 3
 *
 * Output never goes into the repo: the rows carry other people's names.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const REFERENCE = 'https://reanime.cz';
const OUT_DIR = '.tmp/ref-comments';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : fallback;
};

const listFile = flag('--list', null);
const episodes = Number(flag('--episodes', '1'));
const slugs = listFile
	? readFileSync(listFile, 'utf8')
			.split('\n')
			.map((s) => s.trim())
			.filter(Boolean)
	: argv.filter((a) => !a.startsWith('--') && a !== listFile && !/^\d+$/.test(a));

if (!slugs.length) {
	console.error('usage: fetch-reference-comments.mjs <slug...> [--episodes N] | --list file');
	process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(REFERENCE, { waitUntil: 'domcontentloaded' });
await page.evaluate(async () => {
	const res = await fetch('/api/v1/auth/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier: 'itzjay4kyt@gmail.com', password: 'socoolgang' })
	});
	const body = await res.json().catch(() => ({}));
	if (body.token) localStorage.setItem('token', body.token);
});

const collected = [];

for (const slug of slugs) {
	for (let ep = 1; ep <= episodes; ep++) {
		const rows = await page.evaluate(
			async ({ slug, ep }) => {
				const all = [];
				for (let page = 1; page <= 40; page++) {
					const res = await fetch(`/api/v1/anime/comments/${slug}/${ep}?page=${page}&sort=new`);
					if (!res.ok) break;
					const body = await res.json();
					const list = body.comments ?? [];
					for (const c of list) {
						all.push(c);
						for (const r of c.replies ?? []) all.push(r);
					}
					if (!body.has_more || !list.length) break;
await new Promise((r) => setTimeout(r, 250));
				}
				return all;
			},
			{ slug, ep }
		);
		if (!rows.length) continue;
		collected.push({ slug, episode: ep, comments: rows });
		writeFileSync(
			`${OUT_DIR}/${slug}-${ep}.json`,
			JSON.stringify({ slug, episode: ep, comments: rows }, null, 1)
		);
		console.log(`${slug} ep${ep}: ${rows.length} comments`);
	}
}

writeFileSync(`${OUT_DIR}/index.json`, JSON.stringify(collected));
console.log(`wrote ${collected.length} threads to ${OUT_DIR}/index.json`);
await browser.close();
