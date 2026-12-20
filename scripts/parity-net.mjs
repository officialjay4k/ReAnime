import { chromium } from 'playwright';

const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
const bad = [];
page.on('response', (r) => {
  const s = r.status();
  if (s >= 400) bad.push(`${s} ${r.request().method()} ${new URL(r.url()).pathname}`);
});
for (const r of ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/watch/naruto-bjfend',
  '/community', '/schedule', '/news', '/profile/preferences', '/shop', '/xp', '/messages',
  '/notifications', '/friends', '/leaderboard', '/watch2gether']) {
  bad.length = 0;
  await page.goto(B + r, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(600);
  if (bad.length) console.log(r, '->', [...new Set(bad)].join(' | '));
}
await browser.close();
