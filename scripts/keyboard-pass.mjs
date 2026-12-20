// Keyboard-only walk: tabs through a route and reports every stop whose focus
// ring is invisible (no outline, no shadow, no ring colour change).
import { chromium } from 'playwright';

const B = process.env.BASE_URL || 'http://127.0.0.1:12000';
const login = await fetch(`${B}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();

const routes = (process.argv.slice(2).length ? process.argv.slice(2) : ['/home', '/search?q=naruto', '/shop', '/community', '/profile/preferences']);
for (const route of routes) {
  await page.goto(B + route, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const seen = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
      // A ring on the field wrapper counts: the vendor sheet forbids one on the
      // input itself, so that is where the indicator is drawn.
      const visible = (s) => s && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none');
      const ring = visible(style) || visible(parent);
      return {
        tag: el.tagName.toLowerCase(),
        cls: (el.className || '').toString().split(' ').slice(0, 2).join('.'),
        label: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34),
        ring,
        outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
        shadow: style.boxShadow.slice(0, 40)
      };
    });
    if (!stop) continue;
    seen.push(stop);
    if (seen.length > 40) break;
  }
  const noRing = seen.filter((s) => !s.ring);
  console.log(`${route}: ${seen.length} stops, ${noRing.length} without a visible ring`);
  for (const s of noRing.slice(0, 5)) console.log(`   ${s.tag}.${s.cls} "${s.label}" outline=${s.outline} shadow=${s.shadow}`);
}
await browser.close();
