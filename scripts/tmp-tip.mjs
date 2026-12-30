import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto('https://ch.4kun.top/home', { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3500);
const info = await p.evaluate(() => {
  const el = document.querySelector('.xt-tip');
  if (!el) return 'no tip';
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return { cls: el.className, pos: cs.position, right: cs.right, bottom: cs.bottom, top: cs.top, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width)] };
});
console.log(JSON.stringify(info));
await b.close();
