/**
 * Captures the community hub's pinned carousel.
 *
 * The five trending posts are only reachable through the server-rendered page
 * (the JSON endpoint needs a session), so this reads them from the rendered
 * markup the way a visitor sees them and follows each card to its post id.
 * Generated placeholder covers are dropped so the app can rebuild the same SVG
 * from the title. Run with `node scripts/sync-community-pinned.mjs`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('https://reanime.cz/community', { waitUntil: 'networkidle' });
await page.waitForTimeout(4000);

const trending = await page.evaluate(() => {
const clean = (value) => (value ?? '').replace(/\s+/g, ' ').trim();
return [...document.querySelectorAll('[data-slot="carousel-item"]')].map((item, index) => {
const img = item.querySelector('img');
const lines = item.innerText.split('\n').map(clean).filter(Boolean);
const authorIndex = lines.findIndex((line) => line.toLowerCase() === 'by');
return {
index,
category: lines[0] ?? '',
title: clean(img?.alt) || '',
author: authorIndex >= 0 ? (lines[authorIndex + 1] ?? '') : '',
image: img?.src?.startsWith('data:') ? '' : (img?.src ?? '')
};
});
});

for (const entry of trending) {
await page.goto('https://reanime.cz/community', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
const card = page.locator('[data-slot="carousel-item"] [role=button]').nth(entry.index);
await card.click();
await page.waitForTimeout(2000);
entry.id = page.url().split('/community/')[1] ?? '';
entry.href = `/community/${entry.id}`;
delete entry.index;
}

await browser.close();

const file = 'data/community.json';
const store = JSON.parse(await readFile(file, 'utf8'));
store.trending = trending;
await writeFile(file, JSON.stringify(store));
console.log(`captured ${trending.length} pinned posts`);
for (const p of trending) console.log(` - ${p.id} | ${p.category} | ${p.title.slice(0, 34)}`);
