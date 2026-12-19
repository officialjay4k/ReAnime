import { chromium } from 'playwright';
const origin = 'https://ch.4kun.top';
const routes = ['/friends','/xp','/profile/security','/watch/attack-on-titan-p9y2p9/1','/messages'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
const page = await ctx.newPage();
await page.goto(origin + '/', { waitUntil: 'networkidle' });
await page.evaluate(async () => fetch('/api/v1/auth/login', { method:'POST', credentials:'include', headers:{'content-type':'application/json'}, body: JSON.stringify({ identifier: 'qa-bot', password: 'qa-bot-pass' }) }));
for (const r of routes) {
  await page.goto(origin + r, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)).catch(() => {});
  await page.waitForTimeout(700);
  const items = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, [role=button], input:not([type=hidden]), textarea, select, a[href]')) {
      const s = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      if (s.display === 'none' || s.visibility === 'hidden' || box.width === 0 || box.height === 0) continue;
      if (el.closest('header, nav, aside, footer')) continue;
      const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 46);
      out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.getAttribute('type') ? '[' + el.getAttribute('type') + ']' : ''} "${text}"`);
    }
    return [...new Set(out)].slice(0, 40);
  });
  console.log('\n### ' + r + ' | signed in: ' + await page.evaluate(async () => (await fetch('/api/v1/user', { credentials: 'include' })).ok));
  items.forEach((i) => console.log('  ' + i));
}
await browser.close();
