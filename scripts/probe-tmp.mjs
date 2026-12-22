import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const SITE = 'https://reanime.cz';
const b = await chromium.launch();
const shot = async (url, login) => {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  if (login) {
    await p.evaluate(async ([u, pw]) => {
      await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ identifier: u, password: pw }) });
    }, [process.env.LU, process.env.LP]);
    await p.goto(url, { waitUntil: 'domcontentloaded' });
  }
  await p.waitForTimeout(2500);
  return p;
};
const widths = {};
for (const width of [390, 768]) {
  for (const [label, url, login] of [
    ['ref', `${SITE}/@owner`, true],
    ['ours', 'http://localhost:12001/@qaactivity2', false]
  ]) {
    const p = await shot(url, login);
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(400);
    // Same string, same computed typography: only then are the widths comparable.
    const m = await p.evaluate(() => {
      const h = document.querySelector('h1');
      h.textContent = 'owner';
      const r = h.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), size: getComputedStyle(h).fontSize };
    });
    widths[`${label}-${width}`] = m;
    await p.close();
  }
}
writeFileSync('/tmp/h1-same-text.json', JSON.stringify(widths, null, 1));
console.log(JSON.stringify(widths));
await b.close();
