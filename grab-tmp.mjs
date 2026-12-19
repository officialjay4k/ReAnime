import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1400 } })).newPage();
const urls = new Set();
page.on('response', r => { const u = r.url(); if (/static\.anicdn\.cc|avatar-decorations|nameplate|effect/.test(u)) urls.add(u); });
await page.goto('https://reanime.cz/shop', { waitUntil: 'networkidle', timeout: 90000 });
for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 2000); await page.waitForTimeout(700); }
for (const tab of ['Nameplates', 'Profile Effects', 'Boosts']) {
  const t = page.getByRole('button', { name: new RegExp(tab, 'i') }).first();
  if (await t.count()) { await t.click().catch(() => {}); await page.waitForTimeout(1500); for (let i=0;i<6;i++){ await page.mouse.wheel(0,2000); await page.waitForTimeout(500);} }
}
const imgs = await page.evaluate(() => [...document.querySelectorAll('img')].map(i => i.currentSrc || i.src).filter(Boolean));
imgs.forEach(u => urls.add(u));
const cosmetic = [...urls].filter(u => /anicdn|decoration|cosmetic|nameplate|effect/i.test(u));
const dirs = {};
for (const u of cosmetic) { const d = u.split('/').slice(0,-1).join('/'); dirs[d] = (dirs[d]||0)+1; }
console.log('unique cosmetic assets', cosmetic.length);
console.log(Object.entries(dirs).map(([d,n]) => `${n}  ${d}`).join('\n'));
mkdirSync('static/cosmetics', { recursive: true });
let saved = 0;
for (const u of cosmetic) {
  const res = await page.request.get(u).catch(() => null);
  if (!res || !res.ok()) continue;
  const buf = await res.body();
  const name = u.split('/').pop().split('?')[0];
  writeFileSync(`static/cosmetics/${name}`, buf);
  saved++;
}
console.log('saved', saved);
await browser.close();
