import { chromium } from 'playwright';
const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
await page.goto(B + '/search?q=naruto', { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Tab');
  const s = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 60), w: Math.round(r.width), h: Math.round(r.height), outline: cs.outlineStyle, shadow: cs.boxShadow.slice(0, 24), vis: cs.visibility, op: cs.opacity };
  });
  if (s && (s.w === 0 || s.h === 0 || (s.outline === 'none' && s.shadow === 'none'))) console.log(JSON.stringify(s));
}
await browser.close();
