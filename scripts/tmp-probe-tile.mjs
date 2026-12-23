import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto('https://reanime.cz/@J5rdyn', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const out = await p.evaluate(() => {
const h3 = [...document.querySelectorAll('h3')].find((e) => e.textContent.includes('Private Watchlist'));
const tile = h3.previousElementSibling;
const kids = [...tile.children].map((c) => {
const r = c.getBoundingClientRect();
const cs = getComputedStyle(c);
return { cls: c.className, box: [Math.round(r.width), Math.round(r.height)], radius: cs.borderRadius, border: cs.borderWidth + ' ' + cs.borderColor, bg: cs.backgroundColor, transform: cs.transform, filter: cs.filter };
});
const inner = tile.firstElementChild;
return { html: tile.innerHTML.replace(/\s+/g, ' ').slice(0, 600), kids, parentCls: tile.parentElement.className, maxw: getComputedStyle(tile.parentElement).maxWidth };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
