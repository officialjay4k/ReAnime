// Proves the /schedule contrast findings are mid-animation samples: with
// reduced motion the row fade is off and the same page reports nothing.
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const B = process.env.AUDIT_BASE || 'http://127.0.0.1:12003';
const login = await fetch(`${B}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();

for (const route of process.argv.slice(2).length ? process.argv.slice(2) : ['/schedule']) {
  await page.goto(B + route, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  console.log(`reduced-motion ${route}: ${res.violations.length} violations`);
  for (const v of res.violations) console.log(' ', v.id, v.impact, v.nodes.length);
}
await browser.close();
