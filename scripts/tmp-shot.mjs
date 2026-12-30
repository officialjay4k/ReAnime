import { chromium } from 'playwright';
const b = await chromium.launch();
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  await p.goto('https://ch.4kun.top/home', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `.tmp/shots/home-${w}.png` });
  await p.goto('https://ch.4kun.top/anime/naruto-bjfend', { waitUntil: 'networkidle', timeout: 60000 }).catch(()=>null);
  await p.waitForTimeout(2000);
  await p.screenshot({ path: `.tmp/shots/anime-${w}.png` });
}
await b.close();
console.log('shots done');
