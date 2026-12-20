/**
 * Measure layout stability and paint timing on the heavy routes.
 *
 *   AUDIT_BASE=http://127.0.0.1:12003 node scripts/audit-cls.mjs
 *
 * Cumulative layout shift is the one Core Web Vital that a screenshot cannot
 * show, so it is read from the page: a PerformanceObserver accumulates every
 * shift, and the report names the largest single source. Anything over 0.1 is a
 * fail, which is the threshold Google treats as "needs improvement".
 */
import { chromium } from 'playwright';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:12003';
const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/shop'];

const browser = await chromium.launch();
let failures = 0;

for (const route of routes) {
	const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
	const page = await ctx.newPage();
	await page.addInitScript(() => {
		window.__shifts = [];
		window.__lcp = 0;
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries()) {
				if (!entry.hadRecentInput) window.__shifts.push(entry);
			}
		}).observe({ type: 'layout-shift', buffered: true });
		new PerformanceObserver((list) => {
			const entries = list.getEntries();
			window.__lcp = entries[entries.length - 1]?.startTime ?? 0;
		}).observe({ type: 'largest-contentful-paint', buffered: true });
	});

	await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => {});
	// Give late images and fonts a chance to move something.
	await page.waitForTimeout(1200);

	const { cls, lcp, worst } = await page.evaluate(() => {
		const shifts = window.__shifts ?? [];
		const total = shifts.reduce((sum, entry) => sum + entry.value, 0);
		const biggest = shifts.reduce((max, entry) => (entry.value > (max?.value ?? 0) ? entry : max), null);
		return {
			cls: Number(total.toFixed(4)),
			lcp: Math.round(window.__lcp ?? 0),
			worst: biggest
				? {
						value: Number(biggest.value.toFixed(4)),
						source: biggest.sources?.[0]?.node?.outerHTML?.slice(0, 120) ?? ''
					}
				: null
		};
	});

	const pass = cls <= 0.1;
	if (!pass) failures += 1;
	console.log(
		`${pass ? 'PASS' : 'FAIL'}  ${route.padEnd(26)} cls=${cls.toFixed(3)} lcp=${lcp}ms` +
			(worst ? ` worst=${worst.value} ${worst.source.replace(/\s+/g, ' ')}` : '')
	);
	await ctx.close();
}

await browser.close();
console.log(`\n${routes.length - failures}/${routes.length} routes inside the 0.1 CLS budget`);
process.exit(failures ? 1 : 0);
