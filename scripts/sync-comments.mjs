/**
 * Mirrors comment threads that upstream renders server-side but keeps behind a
 * session in its JSON API, so the same rows can be served to our own readers.
 *
 * Covered targets:
 *   `<slug>:1`     first episode of every trending title (watch page)
 *   `news:<slug>`  article threads
 *   `post:<id>`    community post threads
 *
 * Usage: `node scripts/sync-comments.mjs [episodeLimit] [newsLimit] [postLimit]`
 */
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [EPISODES = 24, NEWS = 12, POSTS = 12] = process.argv.slice(2).map(Number);

const trending = JSON.parse(await readFile('data/trending-order.json', 'utf8'));
const news = JSON.parse(await readFile('data/news.json', 'utf8'));
const community = JSON.parse(await readFile('data/community.json', 'utf8'));

const newsSlugs = Object.keys(news.articles ?? {})
	.map((href) => href.replace(/^\/news\//, ''))
	.slice(0, NEWS);

const postIds = Object.keys(community.details ?? {}).slice(0, POSTS);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
const previous = JSON.parse(await readFile('data/comments.json', 'utf8').catch(() => '{}'));
const totals = { ...(previous.__totals ?? {}) };
const out = {};
for (const [key, rows] of Object.entries(previous)) if (key !== '__totals') out[key] = rows;

const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
const curated = (catalog.anime ?? []).map((row) => row.anime_id);
const trendingSlugs = [...new Set([...(trending.day ?? []), ...(trending.week ?? []), ...(trending.month ?? [])])];
const episodeSlugs =
	EPISODES > 0
		? trendingSlugs.slice(0, EPISODES)
		: [...new Set([...trendingSlugs, ...curated])].filter((slug) => !previous[`${slug}:1`]);


/** Reads the mounted thread: the page streams rows in as you scroll. */
async function grab(key, url, slug = '') {
	await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
	await page.waitForTimeout(2000);
	await page.waitForSelector('.comment-container', { timeout: 8000 }).catch(() => {});
	// Rows mount lazily while scrolling, so keep going until the count settles.
	let seen = -1;
	for (let i = 0; i < 18; i++) {
		await page.mouse.wheel(0, 1200);
		await page.waitForTimeout(600);
		const count = await page.evaluate(() => document.querySelectorAll('.comment-container').length);
		if (count === seen) break;
		seen = count;
	}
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
	if (!comments.length) {
		console.log(key, 0);
		return;
	}
	const stated = await page.evaluate(() => {
		const label = [...document.querySelectorAll('h2')]
			.map((node) => node.innerText.trim())
			.find((text) => /^[\d,]+\s+comments?$/i.test(text));
		return label ? Number(label.replace(/[^\d]/g, '')) : 0;
	});
	const resolvedEp = await page.evaluate(() => {
		const h1 = document.querySelector('h1')?.textContent ?? '';
		const match = h1.match(/episode\s+(\d+)/i);
		return match ? Number(match[1]) : null;
	});
	const finalKey = key ?? `${slug}:${resolvedEp ?? 1}`;
	out[finalKey] = comments;
	totals[finalKey] = Math.max(stated, comments.length);
	console.log(finalKey, comments.length, '/', totals[finalKey]);
}

for (const slug of episodeSlugs) {
// Both ends of the list: the first episode and whatever `latest` resolves to.
for (const ep of ['1', 'latest']) await grab(null, `https://reanime.cz/watch/${slug}?ep=${ep}`, slug);
}
for (const slug of newsSlugs) await grab(`news:${slug}`, `https://reanime.cz/news/${slug}`);
for (const id of postIds) await grab(`post:${id}`, `https://reanime.cz/community/${id}`);

await browser.close();
await writeFile('data/comments.json', JSON.stringify({ __totals: totals, ...out }, null, '\t') + '\n');
console.log('threads', Object.keys(out).length, 'comments', Object.values(out).flat().length);
