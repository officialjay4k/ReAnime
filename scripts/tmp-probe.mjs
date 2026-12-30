import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto('https://ch.4kun.top/community', { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(2000);
const info = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    const fixed = getComputedStyle(el).position === 'fixed';
    if (r.right > innerWidth - 40 && r.left > innerWidth - 120 && r.top > 300 && r.top < 700) {
      out.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), fixed, text: (el.textContent || '').trim().slice(0, 20) });
    }
  }
  return out.slice(0, 8);
});
console.log(JSON.stringify(info, null, 1));
await b.close();
