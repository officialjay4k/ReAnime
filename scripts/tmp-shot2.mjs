import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
for (const r of ['/search', '/schedule', '/community', '/shop', '/watch2gether', '/profile']) {
  await p.goto('https://ch.4kun.top' + r, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => null);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `.tmp/shots/${r.slice(1) || 'root'}-1440.png` });
}
await b.close();
console.log('ok');
