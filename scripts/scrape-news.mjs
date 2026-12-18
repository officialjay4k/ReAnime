/**
 * Mirrors the public news section at reanime.cz/news into data/news.json:
 * the listing (cards, tabs) plus every article's head fields and body markup.
 * Run with: node scripts/scrape-news.mjs
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const TABS = ['all', 'announcements', 'updates', 'features', 'seasonal', 'community', 'guides'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('https://reanime.cz/news', { waitUntil: 'networkidle' });
await page.waitForTimeout(3500);

const readList = () =>
	page.evaluate(() =>
		[...document.querySelectorAll('a[href^="/news/"]')].map((a) => {
			const img = a.querySelector('.news-thumb-img');
			return {
				href: a.getAttribute('href'),
				title: a.querySelector('.news-title')?.textContent?.trim() ?? '',
				image: img?.getAttribute('src') ?? '',
				srcset: img?.getAttribute('srcset') ?? '',
				sizes: img?.getAttribute('sizes') ?? '',
				featured: Boolean(a.querySelector('.news-featured')),
				badge: a.querySelector('.news-badge')?.textContent?.trim() ?? '',
				byline: (a.querySelector('.news-desc')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
				date: a.querySelector('.news-date')?.textContent?.trim() ?? '',
				author: a.querySelector('.news-author-name')?.textContent?.trim() ?? '',
				authorAvatar: a.querySelector('.news-author img')?.getAttribute('src') ?? ''
			};
		})
	);

const all = new Map();
for (const item of await readList()) all.set(item.href, item);
let previous = 0;
while (all.size !== previous) {
	previous = all.size;
	await page.mouse.wheel(0, 5000);
	await page.waitForTimeout(1600);
	for (const item of await readList()) all.set(item.href, item);
}

const tabs = {};
for (const tab of TABS) {
	const label = tab === 'all' ? 'All' : tab[0].toUpperCase() + tab.slice(1);
	const button = page.locator(`.news-tab:text-is("${label}")`).first();
	if (!(await button.count())) continue;
	await button.click();
	await page.waitForTimeout(1500);
	tabs[tab] = (await readList()).map((a) => a.href);
}

const articles = {};
for (const item of all.values()) {
	await page.goto('https://reanime.cz' + item.href, { waitUntil: 'networkidle' });
	await page.waitForTimeout(1200);
	articles[item.href] = await page.evaluate(() => {
		const head = document.querySelector('header.art-head');
		const q = (sel) => head?.querySelector(sel);
		const time = q('time');
		const body = document.querySelector('.art-body');
		const related = [...document.querySelectorAll('.art-anime a')].map((a) => ({
			href: a.getAttribute('href'),
			cover: a.querySelector('img')?.getAttribute('src') ?? '',
			title: a.textContent.trim().slice(0, 120)
		}));
		return {
			category: q('.art-cat')?.textContent?.trim() ?? '',
			categoryHref: q('.art-cat')?.getAttribute('href') ?? '',
			datetime: time?.getAttribute('datetime') ?? '',
			date: time?.textContent?.trim() ?? '',
			read: head ? ((head.textContent.match(/(\d+) min read/) || [])[0] ?? '') : '',
			featured: Boolean(q('.art-featured')),
			title: q('.art-title')?.textContent?.trim() ?? '',
			lead: q('.art-lead')?.textContent?.trim() ?? '',
			author: q('.art-author')?.textContent?.trim() ?? '',
			handle: q('.art-byline .text-xs')?.textContent?.trim() ?? '',
			avatar: q('.art-avatar img')?.getAttribute('src') ?? '',
			moderator: Boolean(q('.mod-shield')),
			cover: document.querySelector('.art-cover-box img')?.getAttribute('src') ?? '',
			body: body?.innerHTML ?? '',
			tags: [...document.querySelectorAll('.art-tag')].map((t) => t.textContent.trim()),
			related
		};
	});
}

writeFileSync(
	'data/news.json',
	JSON.stringify({ scraped_at: new Date().toISOString(), tabs, items: [...all.values()], articles }, null, 1)
);
console.log('cards', all.size, 'articles', Object.keys(articles).length);
await browser.close();
