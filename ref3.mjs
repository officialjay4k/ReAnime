import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const L = (o) => console.log(JSON.stringify(o));
const store = () => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = String(localStorage.getItem(k)).slice(0, 120); } return o; });
await p.goto('https://reanime.cz/watch/one-piece-xamk74?ep=1&lang=dub', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForSelector('.episode-grid-stagger', { timeout: 60000 });
await p.waitForTimeout(2000);
L({ store0: await store() });
// search with a real word
const inp = await p.$('input[placeholder="Search episodes..."]');
await inp.click();
await p.keyboard.type('Luffy', { delay: 60 });
await p.waitForTimeout(1200);
L({ searchLuffy: await p.evaluate(() => ({ grid: document.querySelectorAll('[data-episodes-container] a').length, cards: document.querySelectorAll('.ep-card').length, first: document.querySelector('[data-episodes-container] a')?.getAttribute('data-episode') })) });
await p.evaluate(() => { const i = document.querySelector('input[placeholder="Search episodes..."]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
await p.waitForTimeout(600);
// grid scroll: more items?
L({ gridBefore: await p.evaluate(() => document.querySelectorAll('[data-episodes-container] a').length) });
await p.evaluate(() => { const c = document.querySelector('[data-episodes-container]'); c.scrollTop = 400; });
await p.waitForTimeout(1200);
L({ gridAfterScroll: await p.evaluate(() => ({ n: document.querySelectorAll('[data-episodes-container] a').length, first: document.querySelector('[data-episodes-container] a')?.getAttribute('data-episode') })) });
// cards view + spoiler
await p.evaluate(() => { document.querySelector('button[aria-label="Toggle episode view"]')?.click(); });
await p.waitForTimeout(900);
L({ cardsN: await p.evaluate(() => document.querySelectorAll('.ep-card').length), storeView: await store() });
await p.evaluate(() => { document.querySelector('button[aria-label="Toggle spoiler shield"]')?.click(); });
await p.waitForTimeout(900);
L({ spoiler: await p.evaluate(() => {
  const cards = [...document.querySelectorAll('.ep-card')];
  const shielded = cards.filter(c => /is-shielded|Hidden until/i.test(c.innerHTML)).slice(0, 2);
  return { n: cards.length, shielded: shielded.map(c => ({ ep: c.dataset.episode, cls: c.className.replace(/\s+/g, ' '), html: c.innerHTML.replace(/\s+/g, ' ').slice(0, 1100) })) };
}), storeSpoiler: await store() });
// watched state?
L({ watched: await p.evaluate(() => [...document.querySelectorAll('.ep-card.is-watched')].slice(0, 3).map(c => c.dataset.episode)) });
await b.close();
