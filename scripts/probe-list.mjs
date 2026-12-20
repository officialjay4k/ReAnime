import { chromium } from 'playwright';
const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
await page.goto(B + '/watch/naruto-bjfend', { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const lists = [...document.querySelectorAll('.art-selector-list')];
  return lists.map((l) => ({ cls: l.className, tabindex: l.getAttribute('tabindex'), fixed: l.dataset.roleFixed ?? null, parent: l.parentElement?.className, kids: l.children.length }));
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
