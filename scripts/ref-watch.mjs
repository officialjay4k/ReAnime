import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const SITE = 'https://reanime.cz';
const dir = 'docs/reanime-notes/extract-2026-12-21/episodes';
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await ctx.newPage();
await p.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' });
await p.evaluate(async ([u, pw]) => {
  await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ identifier: u, password: pw }) });
}, [process.env.LU, process.env.LP]);

await p.goto(`${SITE}/watch/attack-on-titan-season-3-d5sm7p?ep=1`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);

// Inventory every control inside the episode panel.
const info = await p.evaluate(() => {
  const texts = [];
  for (const el of document.querySelectorAll('button,select,a,[role="tab"]')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const t = (el.textContent || '').trim().slice(0, 40);
    const cs = getComputedStyle(el);
    texts.push({ tag: el.tagName, text: t, cls: String(el.className).slice(0, 120), x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height), font: cs.fontSize, bg: cs.backgroundColor, colour: cs.color });
  }
  return texts;
});
writeFileSync(`${dir}/controls-1440.json`, JSON.stringify(info, null, 1));
console.log('controls', info.length);
await p.screenshot({ path: `${dir}/watch-1440.png`, fullPage: true });
writeFileSync(`${dir}/watch.html`, await p.content());
await browser.close();
