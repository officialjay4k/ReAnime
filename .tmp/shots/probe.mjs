import { chromium } from 'playwright';
const base = 'http://localhost:12000';
const pages = ['/', '/guides', '/watch2gether', '/watch/one-piece-xamk74', '/community'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const out = [];
for (const p of pages) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 160)));
  const res = await page.goto(base + p, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const snow = await page.locator('.xs').count();
  const h1 = await page.locator('h1').first().innerText().catch(() => '');
  await page.screenshot({ path: `.tmp/shots/${p.replace(/\W+/g, '_') || 'home'}.png` });
  out.push({ p, status: res?.status(), snow, h1: h1.slice(0, 60), errs: errs.slice(0, 3) });
  await page.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
