import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(800);
const seen = [];
p.on('framenavigated', () => {});
// click a nav link and sample the bar
const nav = p.locator('a[href="/schedule"]').first();
await nav.click({ noWaitAfter: true }).catch(() => {});
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => {
    const el = document.querySelector('.loading-progress');
    if (!el) return null;
    const wrap = el.parentElement;
    const r = wrap.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { box: { x: r.x, y: r.y, w: Math.round(r.width), h: r.height }, transform: cs.transform, bg: cs.backgroundImage.slice(0, 80) };
  });
  if (s) seen.push(s);
  await p.waitForTimeout(40);
}
console.log(JSON.stringify(seen.slice(0, 6), null, 1), 'samples', seen.length);
await b.close();
