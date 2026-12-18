import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: 'xmasTheme', value: '0', url: 'http://localhost:12000' }]);
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://localhost:12000/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
await p.locator('.xt').click();
const shots = [];
for (const t of [400, 900, 1700, 2500, 4000]) {
  await p.waitForTimeout(t - (shots.at(-1)?.t ?? 0));
  const s = await p.evaluate(() => ({
    root: document.documentElement.className,
    xo: !!document.querySelector('.xo'),
    shards: document.querySelectorAll('.xo-shard').length,
    caps: document.querySelectorAll('.xf-cap').length,
    xs: !!document.querySelector('.xs')
  }));
  shots.push({ t, ...s });
}
await p.screenshot({ path: '.tmp/up/ourx-on.png' });
console.log(JSON.stringify(shots, null, 1), 'errors', errs.slice(0, 3));
await b.close();
