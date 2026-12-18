import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: 'xmasTheme', value: '0', domain: '.reanime.cz', path: '/' }]);
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(800);
await p.locator('.xt').click();
const snaps = [];
for (let i = 0; i < 10; i++) {
  await p.waitForTimeout(260);
  const s = await p.evaluate(() => {
    const cap = document.querySelector('.xo-caption');
    const mark = document.querySelector('.xo-mark');
    const cls = document.querySelector('.xo')?.className ?? '';
    return { t: performance.now() | 0, cap: cap?.textContent ?? null, mark: !!mark, cls: cls.replace('c-7l82dr', '').trim(), shards: document.querySelectorAll('.xo-shard').length, crystal: !!document.querySelector('.xo-crystal') };
  });
  snaps.push(s);
}
console.log(snaps.map((x) => JSON.stringify(x)).join('\n'));
await b.close();
