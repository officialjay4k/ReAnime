// How the reference's All / sub / dub filter behaves on the episode panel.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const SITE = 'https://reanime.cz';
const id = process.argv[2] ?? 'attack-on-titan-season-3-d5sm7p';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await ctx.newPage();
await p.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' });
await p.evaluate(async ([u, pw]) => {
  await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ identifier: u, password: pw }) });
}, [process.env.LU, process.env.LP]);
await p.goto(`${SITE}/watch/${id}?ep=1`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5000);

const read = async () =>
  p.evaluate(() =>
    [...document.querySelectorAll('[data-episodes-container] a.ep-card')].map((a) => ({
      ep: a.getAttribute('data-episode'),
      tags: [...a.querySelectorAll('.ep-tag')].map((t) => t.className.replace(/c-\w+/g, '').trim()),
      text: a.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)
    }))
  );

const out = { all: await read() };
for (const [label, title] of [['sub', 'Subbed episodes'], ['dub', 'Dubbed episodes']]) {
  await p.click(`button[title="${title}"]`);
  await p.waitForTimeout(900);
  out[label] = await read();
  await p.screenshot({ path: `docs/reanime-notes/extract-2026-12-21/episodes/filter-${label}.png` });
  await p.click('button[title="All episodes"]');
  await p.waitForTimeout(600);
}
writeFileSync('docs/reanime-notes/extract-2026-12-21/episodes/filter-behaviour.json', JSON.stringify(out, null, 1));
for (const key of ['all', 'sub', 'dub']) console.log(key, out[key].length, JSON.stringify(out[key].slice(0, 3)));
await browser.close();
