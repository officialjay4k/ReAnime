import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
await page.goto(B + '/home', { waitUntil: 'networkidle' });
const res = await new AxeBuilder({ page }).withRules(['label-content-name-mismatch']).analyze();
const seen = new Set();
for (const v of res.violations) for (const n of v.nodes) {
  const label = (n.html.match(/aria-label="([^"]*)"/) || [])[1] ?? '(none)';
  const key = label.replace(/\d+/g, '#');
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(JSON.stringify(label).slice(0, 60).padEnd(62), '|', n.html.slice(0, 90));
}
await browser.close();
