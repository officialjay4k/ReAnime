import { chromium } from 'playwright';

/**
 * Prints the heading outline of a route, so a skipped level is visible without
 * reading the markup. `node scripts/heading-outline.mjs /watch/naruto-bjfend`.
 */

const base = process.env.BASE_URL ?? 'http://127.0.0.1:12003';
const routes = process.argv.slice(2);

if (!routes.length) {
	console.error('usage: node scripts/heading-outline.mjs /path [/path...]');
	process.exit(2);
}

const browser = await chromium.launch();
for (const route of routes) {
	const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
	await page.goto(base + route, { waitUntil: 'networkidle' });
	const headings = await page.evaluate(() =>
		[...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
			.filter((el) => (el.textContent ?? '').trim())
			.map((el) => ({
				level: Number(el.tagName[1]),
				text: (el.textContent ?? '').trim().slice(0, 70),
				hidden: !el.getClientRects().length
			}))
	);
	console.log(`\n${route}`);
	for (const h of headings) {
		console.log(`  h${h.level}${h.hidden ? ' (hidden)' : ''}  ${h.text}`);
	}
	await page.close();
}
await browser.close();
