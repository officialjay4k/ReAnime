import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: 'xmasTheme', value: '0', domain: '.reanime.cz', path: '/' }]);
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'domcontentloaded' });
for (const t of [500, 1200, 2000, 3000, 5000, 8000]) {
  await p.waitForTimeout(t === 500 ? 500 : t - (t === 1200 ? 500 : t === 2000 ? 1200 : t === 3000 ? 2000 : t === 5000 ? 3000 : 5000));
  const s = await p.evaluate(() => ({ cls: document.documentElement.className, cookie: document.cookie.match(/xmasTheme=([01])/)?.[1] ?? null, xs: !!document.querySelector('.xs'), xo: !!document.querySelector('.xo') }));
  console.log(t, JSON.stringify(s));
}
await b.close();
