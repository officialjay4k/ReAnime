import { chromium } from 'playwright';
const b = await chromium.launch();
const shots = [];
for (const [name, url] of [['up', 'https://reanime.cz/home'], ['our', 'http://localhost:12000/home']]) {
  for (const [vp, size] of [['desk', { width: 1440, height: 900 }], ['mob', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: size });
    const p = await ctx.newPage();
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `.tmp/up/hdr-${name}-${vp}.png`, clip: { x: 0, y: 0, width: size.width, height: 100 } });
    const info = await p.evaluate(() => {
      const hdr = document.querySelector('header.hdr');
      if (!hdr) return null;
      const r = hdr.getBoundingClientRect();
      const left = hdr.querySelector('.flex.items-center');
      const right = hdr.querySelectorAll('.flex.items-center');
      const logo = hdr.querySelector('img');
      const lr = logo?.getBoundingClientRect();
      return {
        h: r.height,
        logo: lr ? { w: Math.round(lr.width), h: Math.round(lr.height), x: Math.round(lr.x) } : null,
        children: [...hdr.querySelectorAll(':scope > div:last-child > div')].map((d) => ({
          cls: d.className.slice(0, 60),
          box: (() => { const b = d.getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width), h: Math.round(b.height) }; })()
        }))
      };
    });
    shots.push({ name, vp, info });
    await ctx.close();
  }
}
console.log(JSON.stringify(shots, null, 1));
await b.close();
