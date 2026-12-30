import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://ch.4kun.top/home', { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(4000);
const info = await p.evaluate(() => {
  const out = [];
  document.querySelectorAll('.hero-surface, .hero-art, .hero-art--mobile, .hero-art--desktop').forEach((el) => {
    const cs = getComputedStyle(el);
    out.push({ cls: el.className.slice(0, 60), bg: (cs.backgroundImage || '').slice(0, 110), op: cs.opacity, disp: cs.display, rect: [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)] });
  });
  const lcp = performance.getEntriesByType('largest-contentful-paint').map(e => ({ t: Math.round(e.startTime), url: e.url || '', size: e.size }));
  return { out, lcp };
});
console.log(JSON.stringify(info, null, 1).slice(0, 2200));
await b.close();
