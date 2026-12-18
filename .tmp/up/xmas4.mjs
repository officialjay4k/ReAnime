import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'domcontentloaded' });
const seen = [];
for (let i = 0; i < 24; i++) {
  const s = await p.evaluate(() => ({ cls: document.documentElement.className, cookie: document.cookie.match(/xmasTheme=([01])/)?.[1] ?? null, xs: !!document.querySelector('.xs'), xo: document.querySelector('.xo')?.className ?? null }));
  if (!seen.length || JSON.stringify(seen.at(-1).s) !== JSON.stringify(s)) seen.push({ i: i * 250, s });
  await p.waitForTimeout(250);
}
console.log(seen.map((x) => `${x.i}ms ${JSON.stringify(x.s)}`).join('\n'));
await b.close();
