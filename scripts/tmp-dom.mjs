import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto('https://ch.4kun.top/community', { waitUntil: 'networkidle', timeout: 60000 });
const r = await p.evaluate(() => {
  const out = [];
  document.querySelectorAll('button, a, div').forEach((el) => {
    const b = el.getBoundingClientRect();
    if (b.left > 330 && b.width > 20 && b.width < 80 && b.top > 330 && b.top < 460) {
      out.push({ tag: el.tagName, cls: el.className.slice(0, 90), label: el.getAttribute('aria-label'), rect: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)], html: el.outerHTML.slice(0, 120) });
    }
  });
  return out.slice(0, 6);
});
console.log(JSON.stringify(r, null, 1));
await b.close();
