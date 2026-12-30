import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const B = process.env.B ?? 'http://127.0.0.1:12003';
const browser = await chromium.launch();
const width = Number(process.env.W ?? 1440);
const ctx = await browser.newContext({
	viewport: { width, height: 900 },
	isMobile: width < 500,
	hasTouch: width < 500
});
const page = await ctx.newPage();
for (const route of process.argv.slice(2)) {
	await page.goto(B + route, { waitUntil: 'load' });
	await page.waitForTimeout(3000);
	const res = await new AxeBuilder({ page }).analyze();
	console.log('==', route, res.violations.length, 'violations');
	for (const v of res.violations) {
		for (const n of v.nodes) {
			const d = n.any?.[0]?.data ?? {};
			console.log(
				v.id,
				'|',
				d.fgColor,
				'on',
				d.bgColor,
				'=',
				d.contrastRatio,
				'|',
				n.target.join(' ')
			);
		}
	}
}
await browser.close();
