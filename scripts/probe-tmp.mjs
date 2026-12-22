import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const SITE = 'https://reanime.cz';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await c.newPage();
await p.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' });
await p.evaluate(async ([u, pw]) => {
  await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ identifier: u, password: pw }) });
}, [process.env.LU, process.env.LP]);
await p.goto(`${SITE}/watch/naruto-bjfend?ep=1`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6500);
await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^1-100$/.test(x.textContent.trim()))?.click());
await p.waitForTimeout(700);
await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '101-200')?.click());
await p.waitForTimeout(1800);
const isList = await p.evaluate(() => !!document.querySelector('[data-episodes-container] .ep-collapse'));
if (!isList) {
  await p.evaluate(() => document.querySelector('button[aria-label="Toggle episode view"]')?.click());
  await p.waitForTimeout(1500);
}
const info = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-episodes-container] > *')];
  return rows
    .map((row) => {
      const link = row.matches('a') ? row : row.querySelector('a');
      const n = Number(link?.getAttribute('data-episode'));
      return { n, wrapper: row.className.replace(/\s+/g, ' ').slice(0, 60), delay: getComputedStyle(row).animationDelay, name: getComputedStyle(row).animationName };
    })
    .filter((r) => r.n >= 156 && r.n <= 158);
});
writeFileSync('docs/reanime-notes/extract-2026-12-21/episodes/list-wrapper-classes.json', JSON.stringify({ isList, info }, null, 1));
console.log(JSON.stringify(info));
await b.close();
