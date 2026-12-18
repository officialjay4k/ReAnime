/**
 * Mirrors the first episode's comment thread for the titles people actually open.
 *
 * `/api/v1/comments` answers 401 for everyone, but the watch page renders the
 * thread server-side, so the rows are read off the DOM (author, handle, avatar,
 * rank, level, relative time, body, votes). Keys are `<slug>:<episode>`, the
 * same key `episodeComments` uses. Run with `node scripts/sync-comments.mjs [n]`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const LIMIT = Number(process.argv[2] ?? 24);
const trending = JSON.parse(await readFile('data/trending-order.json', 'utf8'));
const slugs = [
	...new Set([...(trending.day ?? []), ...(trending.week ?? []), ...(trending.month ?? [])])
].slice(0, LIMIT);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
const out = {};
const totals = {};

for (const slug of slugs) {
	await page.goto(`https://reanime.cz/watch/${slug}?ep=1`, {
		waitUntil: 'domcontentloaded',
		timeout: 60000
	});
	await page.waitForTimeout(2000);
	if (!page.url().includes(`/watch/${slug}`)) {
		console.log(slug, 'redirected');
		continue;
	}
	// The thread sits below the fold and mounts once scrolled into view.
	for (let i = 0; i < 2; i++) {
		await page.mouse.wheel(0, 900);
		await page.waitForTimeout(400);
	}
	await page.waitForSelector('.comment-container', { timeout: 8000 }).catch(() => {});
	const comments = await page.evaluate(() => {
		const clean = (value) =>
			String(value ?? '')
				.replace(/\s+/g, ' ')
				.trim();
		return [...document.querySelectorAll('.comment-container')]
			.map((node) => {
				const author = node.querySelector('a[title][href^="/@"]');
				const avatar = node.querySelector('img[src*="anicdn"], img[src*="uploads"]');
				const body = node.querySelector('.prose');
				const time =
					[...node.querySelectorAll('span')]
						.map((s) => clean(s.textContent))
						.find((t) => /\b(ago|just now)\b/i.test(t)) ?? '';
				const like = node
					.querySelector('button[aria-label="Like"]')
					?.parentElement?.querySelector('span')?.textContent;
				return {
					id: (node.id ?? '').replace(/^comment-/, ''),
					author: clean(author?.getAttribute('title') ?? author?.textContent),
					handle: (author?.getAttribute('href') ?? '').replace(/^\/@/, ''),
					avatar: avatar?.getAttribute('src') ?? '',
					rank: clean(node.querySelector('.rt-n')?.textContent),
					level: Number(clean(node.querySelector('.rt-lv')?.textContent)) || 0,
					time,
					body: clean(body?.textContent),
					votes: Number(clean(like)) || 0
				};
			})
			.filter((row) => row.body)
			.slice(0, 15);
	});
	if (comments.length) {
out[`${slug}:1`] = comments;
const stated = await page.evaluate(() => {
const label = [...document.querySelectorAll('h2')]
.map((node) => node.innerText.trim())
.find((text) => /^[\d,]+\s+comments?$/i.test(text));
return label ? Number(label.replace(/[^\d]/g, '')) : 0;
});
totals[`${slug}:1`] = Math.max(stated, comments.length);
}
	console.log(slug, comments.length);
}

await browser.close();
await writeFile('data/comments.json', JSON.stringify({ __totals: totals, ...out }, null, '\t') + '\n');
console.log('threads', Object.keys(out).length, 'comments', Object.values(out).flat().length);
