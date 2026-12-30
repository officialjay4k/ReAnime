import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
for (const [name, url] of [['home', '/home'], ['anime', '/anime/naruto-bjfend'], ['shop', '/shop']]) {
  await p.goto('https://ch.4kun.top' + url, { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `.tmp/shots/v-${name}-390.png` });
}
const labels = await p.evaluate(() => [...document.querySelectorAll('.bn-label')].map((n) => n.textContent.trim()));
console.log('dock labels', JSON.stringify(labels));
await b.close();
