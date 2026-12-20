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

const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/shop', '/profile/preferences', '/xp', '/news', '/watch2gether'];
for (const r of routes) {
  await page.goto(B + r, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => {
    const rects = [];
    for (const el of document.querySelectorAll('a[href], button, [role="button"], input, select, textarea, [tabindex]:not([tabindex="-1"])')) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const hit = el.getBoundingClientRect();
      rects.push({ el, w: hit.width, h: hit.height, cx: hit.x + hit.width / 2, cy: hit.y + hit.height / 2,
        label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 32) });
    }
    const fails = [];
    for (const a of rects) {
      if (a.w >= 24 && a.h >= 24) continue;
      const crowded = rects.some((b) => {
        if (b === a) return false;
        const dx = a.cx - b.cx;
        const dy = a.cy - b.cy;
        return Math.hypot(dx, dy) < 24;
      });
      if (!crowded) continue;
      fails.push({ w: Math.round(a.w), h: Math.round(a.h), label: a.label });
    }
    return { total: rects.length, fails };
  });
  console.log(String(r).padEnd(24), 'interactive', String(res.total).padStart(3), 'below 24px and crowded:', res.fails.length,
    res.fails.slice(0, 3).map((f) => `${f.w}x${f.h} ${f.label}`).join(' | '));
}
await browser.close();
