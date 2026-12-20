import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const BASE = process.env.A11Y_BASE ?? 'http://127.0.0.1:12013';
const PAGES = [
	'/',
	'/schedule',
	'/community',
	'/guides',
	'/guides/level-system',
	'/login',
	'/register',
	'/anime/naruto-bjfend',
	'/watch/naruto-bjfend?ep=1',
	'/news',
	'/requests',
	'/leaderboard',
	'/search?q=naruto'
];

const browser = await chromium.launch();
let total = 0;

for (const width of [1440, 390]) {
	console.log(`\n--- ${width}px`);
	const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
	for (const path of PAGES) {
		const page = await context.newPage();
		await page.goto(BASE + path, { waitUntil: 'load', timeout: 45000 });
		await page.waitForTimeout(1800);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
			.analyze();
		const violations = results.violations.filter((v) => v.impact !== 'minor');
		total += violations.length;
		const label = `${path} (${width})`.padEnd(40);
		if (!violations.length) {
			console.log(`${label} clean`);
		} else {
			for (const violation of violations) {
				console.log(`${label} ${violation.impact} ${violation.id}: ${violation.nodes.length} node(s)`);
				console.log(`    e.g. ${violation.nodes[0].target.join(' ')} — ${violation.nodes[0].failureSummary?.split('\n')[1]?.trim() ?? ''}`);
			}
		}
		await page.close();
	}
	await context.close();
}

await browser.close();
console.log(`\n${total} non-minor violation groups`);
