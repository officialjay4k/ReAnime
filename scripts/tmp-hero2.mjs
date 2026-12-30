import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://ch.4kun.top/home', { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(4000);
const info = await p.evaluate(() => {
  const lcp = performance.getEntriesByType('largest-contentful-paint').map(e => ({ t: Math.round(e.startTime), url: e.url || '', size: e.size, el: e.element ? e.element.className.slice(0, 70) : '' }));
  const imgs = [...document.querySelectorAll('img')].slice(0, 6).map(i => ({ cls: i.className.slice(0, 50), src: i.currentSrc.slice(-60), w: i.naturalWidth }));
  const hero = document.querySelector('.hero-surface');
  return { lcp, imgs, heroHtml: hero ? hero.outerHTML.slice(0, 900) : 'none' };
});
console.log(JSON.stringify(info, null, 1).slice(0, 2600));
await b.close();
