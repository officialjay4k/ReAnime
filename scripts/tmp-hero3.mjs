import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto('https://ch.4kun.top/home', { waitUntil: 'networkidle', timeout: 60000 });
const r = await p.evaluate(() => {
  const hero = document.querySelector('section, .hero, [class*="hero"]');
  const out = [];
  document.querySelectorAll('section, div').forEach((el) => {
    const b = el.getBoundingClientRect();
    if (b.height > 400 && b.width > 300 && b.top < 100) {
      out.push({ cls: el.className.toString().slice(0, 80), h: Math.round(b.height), top: Math.round(b.top) });
    }
  });
  return out.slice(0, 6);
});
console.log(JSON.stringify(r, null, 1));
await b.close();
