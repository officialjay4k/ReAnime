import { chromium } from 'playwright';

const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();

const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/shop', '/profile/preferences', '/xp', '/news'];
const tally = {};
for (const r of routes) {
  await page.goto(B + r, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(300);
  const small = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('a[href], button, [role="button"], input, select, textarea, [tabindex]:not([tabindex="-1"])')) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (rect.width < 44 || rect.height < 44) {
        const label = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40);
        out.push({ w: Math.round(rect.width), h: Math.round(rect.height), tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().split(' ').slice(0, 2).join('.'), label });
      }
    }
    return out;
  });
  for (const s of small) {
    const key = `${s.tag}.${s.cls}|${s.w}x${s.h}`;
    tally[key] = tally[key] || { ...s, count: 0, pages: new Set() };
    tally[key].count++;
    tally[key].pages.add(r);
  }
  console.log(String(r).padEnd(26), 'targets under 44px:', small.length);
}
console.log('--- most common undersized targets');
for (const t of Object.values(tally).sort((a, b) => b.count - a.count).slice(0, 18)) {
  console.log(`${String(t.w + 'x' + t.h).padEnd(9)} ${t.tag.padEnd(6)} ${String(t.cls).slice(0, 34).padEnd(36)} x${String(t.count).padStart(3)}  ${t.label}`);
}
await browser.close();
