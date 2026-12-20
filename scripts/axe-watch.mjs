import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
for (const r of ['/watch/naruto-bjfend', '/schedule']) {
  await page.goto(B + r, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(600);
  const res = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  for (const v of res.violations) {
    console.log(`\n== ${r} :: ${v.id} (${v.impact}) x${v.nodes.length}`);
    for (const n of v.nodes.slice(0, 3)) {
      console.log('  target:', n.target.join(' '));
      console.log('  html  :', n.html.slice(0, 130));
      console.log('  why   :', (n.any?.[0]?.message || n.all?.[0]?.message || '').slice(0, 160));
    }
  }
}
await browser.close();
