import { chromium } from 'playwright';
const routes = ['/home', '/search', '/anime/naruto-bjfend', '/schedule', '/profile', '/shop', '/community', '/news'];
const sizes = [{ w: 390, h: 844, n: '390' }, { w: 1440, h: 900, n: '1440' }];
const b = await chromium.launch();
for (const s of sizes) {
  const ctx = await b.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  for (const r of routes) {
    await p.goto('https://ch.4kun.top' + r, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1200);
    const name = r.replace(/\//g, '_') || '_root';
    await p.screenshot({ path: `.tmp/shots/${name}-${s.n}.png` });
  }
  await ctx.close();
}
await b.close();
console.log('sweep done');
