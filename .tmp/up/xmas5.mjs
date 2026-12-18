import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: 'xmasTheme', value: '1', domain: '.reanime.cz', path: '/' }]);
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.backgroundImage.includes('url(') && (el.className?.toString?.().includes('xo') || el.className?.toString?.().includes('xs') || cs.position === 'fixed')) {
      const r = el.getBoundingClientRect();
      out.push({ cls: el.className.toString().slice(0, 50), pos: cs.position, z: cs.zIndex, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], op: cs.opacity });
    }
  }
  return { out: out.slice(0, 20), root: document.documentElement.className, xs: !!document.querySelector('.xs'), xo: document.querySelector('.xo')?.className };
});
console.log(JSON.stringify(info, null, 1));
await p.screenshot({ path: '.tmp/up/xmas-steady.png' });
await b.close();
