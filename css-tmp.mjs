import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const assets = new Set();
page.on('response', (r) => { const u = r.url(); if (/\.(css|js)(\?|$)/.test(u)) assets.add(u); });
await page.goto('https://reanime.cz/shop', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(2500);
mkdirSync('docs/reanime-notes/cosmetics-assets', { recursive: true });
let hits = [];
let i = 0;
for (const url of assets) {
  const res = await page.request.get(url).catch(() => null);
  if (!res || !res.ok()) continue;
  const text = await res.text();
  if (!/aurora_ice_fox|nameplate|profile_effect/.test(text)) continue;
  const name = `docs/reanime-notes/cosmetics-assets/${i++}-${url.split('/').pop().split('?')[0]}`;
  writeFileSync(name, text);
  const ids = [...new Set(text.match(/[a-z0-9_]+/g).filter((w) => /^aurora_ice_fox$/.test(w)))];
  hits.push(`${name} (${text.length}b) aurora:${ids.length}`);
}
console.log('assets scanned', assets.size);
console.log(hits.join('\n') || 'no asset mentioned a frame id');
await browser.close();
