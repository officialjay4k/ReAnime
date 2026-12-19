import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1200 } })).newPage();
await page.goto('https://reanime.cz/shop', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const out = [];
  const imgs = [...document.querySelectorAll('img')].slice(0, 12).map(i => i.src);
  const cards = [...document.querySelectorAll('[class*=card], [class*=item]')].slice(0, 6).map(e => ({ cls: e.className.toString().slice(0,120), html: e.outerHTML.slice(0, 400) }));
  const bg = [...document.querySelectorAll('*')].map(e => getComputedStyle(e).backgroundImage).filter(v => v && v !== 'none').slice(0, 8);
  return { imgs, cards, bg, text: document.body.innerText.slice(0, 600) };
});
console.log(JSON.stringify(info, null, 1).slice(0, 3500));
await browser.close();
