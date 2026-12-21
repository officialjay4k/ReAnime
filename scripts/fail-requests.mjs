import { chromium } from 'playwright';

const B = process.env.B ?? 'http://127.0.0.1:12003';
const route = process.argv[2] ?? '/watch/naruto-bjfend';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('response', (res) => {
	if (res.status() >= 400) console.log(res.status(), res.request().resourceType(), res.url().slice(0, 160));
});
await page.goto(B + route, { waitUntil: 'load' });
await page.waitForTimeout(4000);
await browser.close();
