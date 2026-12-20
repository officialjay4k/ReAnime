// Detail pass: names every remaining axe node for the two heaviest routes.
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const B = process.env.BASE_URL || 'http://127.0.0.1:12000';
const login = await fetch(`${B}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
// The chat stream never closes, and a browser only holds six connections per host:
// after a few routes a navigation waits for a socket that will not free. Aborting it
// changes nothing about the DOM these audits measure.
await ctx.route('**/api/v1/chat/stream*', (route) => route.abort());
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();

for (const route of process.argv.slice(2).length ? process.argv.slice(2) : ['/watch/naruto-bjfend', '/schedule']) {
  await page.goto(B + route, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForTimeout(600);
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  for (const violation of res.violations) {
    console.log(`\n== ${route} :: ${violation.id} (${violation.impact}) x${violation.nodes.length}`);
    for (const node of violation.nodes.slice(0, 3)) {
      console.log('  target:', node.target.join(' '));
      console.log('  html  :', node.html.slice(0, 130));
      console.log('  why   :', (node.any?.[0]?.message || node.all?.[0]?.message || '').slice(0, 160));
    }
  }
}
await browser.close();
