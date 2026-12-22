import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const run = async (label, url, login) => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  await p.goto(url, { waitUntil: 'networkidle' });
  if (login) {
    await p.evaluate(async ([u, pw]) => {
      await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ identifier: u, password: pw }) });
    }, [process.env.LU, process.env.LP]);
    await p.goto(url, { waitUntil: 'networkidle' });
  }
  await p.waitForTimeout(3500);
  const titles = () => p.evaluate(() =>
    [...document.querySelectorAll('a[href*="/anime/"]')].slice(0, 6).map((a) => (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean)
  );
  const before = await titles();
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^EN\s*JP$/.test(x.textContent.trim()))?.click());
  await p.waitForTimeout(2500);
  const after = await titles();
  const storage = await p.evaluate(() => Object.entries(localStorage).filter(([k]) => /title|lang|romaji/i.test(k)));
  await b.close();
  return { label, before, after, storage };
};
const ref = await run('ref', 'https://reanime.cz/schedule', false);
const ours = await run('ours', 'http://localhost:12001/schedule', false);
writeFileSync('docs/reanime-notes/extract-2026-12-21/title-lang-effect.json', JSON.stringify({ ref, ours }, null, 1));
console.log(JSON.stringify({ ref, ours }).slice(0, 1600));
