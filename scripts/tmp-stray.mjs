import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto('https://ch.4kun.top/home', { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(2500);
const stray = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length) continue;
    const t = (el.textContent || '').trim();
    if (!t || t.length > 6) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.left < 24 && r.top > 100 && r.top < 700) out.push({ t, cls: String(el.className).slice(0, 50), left: Math.round(r.left), top: Math.round(r.top) });
  }
  return out;
});
console.log(JSON.stringify(stray, null, 1).slice(0, 1200));
await b.close();
