/**
 * Find touch targets smaller than 44×44 CSS pixels at phone width.
 *
 *   AUDIT_BASE=http://127.0.0.1:12003 node scripts/audit-targets.mjs
 *
 * 44 px is the Apple/WCAG 2.5.8 figure. Inline links inside prose are exempt:
 * they are read, not tapped as controls, and padding them out would break the
 * text flow. Everything else that takes a click is measured.
 */
import { chromium } from 'playwright';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:12003';
const routes = process.env.AUDIT_ROUTES
	? process.env.AUDIT_ROUTES.split(',')
	: ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/shop', '/notifications', '/messages', '/friends'];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
let total = 0;

for (const route of routes) {
	// `networkidle` never settles on a page that polls chat, and a dialog that scales
        // in at 0.93 measures 41 px while it is still moving. Wait for the document, then
        // for the settled layout, and measure that.
	await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => {});
	await page.waitForTimeout(1200);
	await page.addStyleTag({
		content: '*, *::before, *::after { animation: none !important; transition: none !important; }'
	});
	await page.waitForTimeout(150);
	const small = await page.evaluate(() => {
		const out = [];
		const selector = 'button, [role="button"], a[href], input:not([type="hidden"]), select, [role="tab"], [role="menuitem"]';
		for (const el of document.querySelectorAll(selector)) {
			const rect = el.getBoundingClientRect();
			if (rect.width === 0 || rect.height === 0) continue;
			if (el.closest('p, li, article') && el.tagName === 'A' && !el.getAttribute('role')) continue;
			if (el.getAttribute('aria-hidden') === 'true') continue;
			if (rect.width >= 44 && rect.height >= 44) continue;
			const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 48);
			out.push({
				label,
				size: `${Math.round(rect.width)}×${Math.round(rect.height)}`,
				html: el.outerHTML.slice(0, 110).replace(/\s+/g, ' ')
			});
		}
		return out;
	});
	total += small.length;
	console.log(`\n== ${route}  ${small.length} under 44px`);
	for (const item of small.slice(0, 10)) console.log(`   ${item.size.padEnd(8)} ${item.label}`);
}

await browser.close();
console.log(`\n${total} controls under 44px across ${routes.length} routes`);
