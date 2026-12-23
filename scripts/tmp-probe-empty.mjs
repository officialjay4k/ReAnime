import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto('https://reanime.cz/@J5rdyn', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
const out = [];
const h3 = [...document.querySelectorAll('h3')].find((e) => e.textContent.includes('Private Watchlist'));
if (!h3) return ['no h3'];
const chain = [];
let el = h3;
for (let i = 0; i < 4 && el; i++) {
const r = el.getBoundingClientRect();
const cs = getComputedStyle(el);
chain.push({
i, tag: el.tagName, cls: (el.className || '').slice(0, 90),
box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
pad: cs.padding, gap: cs.gap, fs: cs.fontSize, fw: cs.fontWeight, color: cs.color
});
el = el.parentElement;
}
// the tile: previous sibling of the h3 that holds an svg
let tile = h3.previousElementSibling;
while (tile && !tile.querySelector('svg')) tile = tile.previousElementSibling;
if (tile) {
const r = tile.getBoundingClientRect();
const cs = getComputedStyle(tile);
chain.push({ tile: true, cls: (tile.className || '').slice(0, 120), box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], radius: cs.borderRadius, border: cs.border, bg: cs.backgroundColor, color: cs.color });
const svg = tile.querySelector('svg');
const sr = svg.getBoundingClientRect();
chain.push({ svg: true, box: [Math.round(sr.width), Math.round(sr.height)], cls: (svg.getAttribute('class') || '').slice(0, 80) });
}
const pEl = h3.nextElementSibling;
if (pEl) {
const r = pEl.getBoundingClientRect();
const cs = getComputedStyle(pEl);
chain.push({ p: true, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], fs: cs.fontSize, fw: cs.fontWeight, color: cs.color, lh: cs.lineHeight, maxw: cs.maxWidth, mt: cs.marginTop });
}
const sec = h3.closest('section') || h3.closest('div');
return chain;
});
console.log(JSON.stringify(info, null, 1));
await b.close();
