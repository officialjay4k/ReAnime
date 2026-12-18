// Walks the deployed site: loads pages in a real browser, records hydration
// errors and blank bodies, follows internal links up to a page budget, then
// re-checks every discovered internal link with a plain request so dead links
// show up even when no page links to them twice.
//
//   node scripts/crawl-live.mjs https://ch.4kun.top 40

import { chromium } from 'playwright';

const base = (process.argv[2] ?? 'https://ch.4kun.top').replace(/\/$/, '');
const budget = Number(process.argv[3] ?? 40);

const browser = await chromium.launch();
const page = await browser.newPage();

const seen = new Set();
const queue = ['/'];
const broken = [];
const brokenPages = [];

while (queue.length && seen.size < budget) {
	const route = queue.shift();
	if (seen.has(route)) continue;
	seen.add(route);

	const errors = [];
	const onError = (e) => errors.push(e.message.split('\n')[0]);
	page.on('pageerror', onError);
	const response = await page
		.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 })
		.catch(() => null);
	await page.waitForTimeout(350);

	const { text, nodes, links } = await page.evaluate(() => ({
		text: document.body.innerText.replace(/\s+/g, ' ').trim().length,
		nodes: document.querySelectorAll('*').length,
		links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))
	}));
	page.off('pageerror', onError);

	const status = response?.status() ?? 0;
	const blank = status === 200 && text < 40;
	if (errors.length || blank) brokenPages.push({ route, status, text, errors });

	for (const href of links) {
		if (!href || !href.startsWith('/') || href.startsWith('//')) continue;
		const path = href.split('#')[0];
		if (!path || path.startsWith('/api/')) continue;
		if (!seen.has(path) && !queue.includes(path)) queue.push(path);
	}

	console.log(
		`${errors.length || blank ? 'FAIL' : 'ok  '} ${status} ${String(nodes).padStart(5)}n ${route}` +
			(errors.length ? ` — ${errors[0]}` : '') +
			(blank ? ' — blank body' : '')
	);
}

const links = [...seen].sort();
for (const route of links) {
	const response = await page.request.get(base + route, { maxRedirects: 0 }).catch(() => null);
	const status = response?.status() ?? 0;
	if (status >= 400) broken.push({ route, status });
}

await browser.close();

console.log(`\npages loaded: ${seen.size}`);
console.log(`pages with hydration errors or blank bodies: ${brokenPages.length}`);
for (const p of brokenPages) console.log(`  ${p.route} — ${p.errors[0] ?? 'blank'}`);
console.log(`internal links returning >=400: ${broken.length}`);
for (const l of broken) console.log(`  ${l.status} ${l.route}`);
process.exit(broken.length + brokenPages.length ? 1 : 0);
