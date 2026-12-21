import { chromium } from 'playwright';

const B = process.env.B ?? 'http://127.0.0.1:12003';
const width = Number(process.env.W ?? 390);
const browser = await chromium.launch();
const ctx = await browser.newContext({
	viewport: { width, height: 900 },
	isMobile: width < 500,
	hasTouch: width < 500
});
const page = await ctx.newPage();
await page.goto(B + '/profile/preferences', { waitUntil: 'load' });
await page.waitForTimeout(2500);

const rows = await page.evaluate(() =>
	[...document.querySelectorAll('.tier-btn')].map((el) => {
		const st = getComputedStyle(el);
		const thumb = el.closest('.tier-seg')?.querySelector('.tier-thumb');
		const ts = thumb ? getComputedStyle(thumb) : null;
		return {
			text: (el.textContent || '').trim().slice(0, 14),
			cls: el.className,
			checked: el.getAttribute('aria-checked'),
			color: st.color,
			thumbBg: ts ? ts.backgroundColor : null,
			thumbOpacity: ts ? ts.opacity : null,
			thumbRect: thumb ? Math.round(thumb.getBoundingClientRect().height) : null
		};
	})
);
console.log(JSON.stringify(rows, null, 1));
await browser.close();
