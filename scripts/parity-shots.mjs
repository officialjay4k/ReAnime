import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const B = 'http://127.0.0.1:12000';
const OUT = 'docs/parity/2026-12-16';
mkdirSync(OUT, { recursive: true });

const login = await fetch(B + '/api/v1/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const raw = login.headers.get('set-cookie') || '';
const [name, value] = raw.split(';')[0].split('=');

const browser = await chromium.launch();
const ctx = await browser.newContext();
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/watch/naruto-bjfend',
  '/community', '/schedule', '/news', '/profile/preferences', '/shop', '/xp', '/messages',
  '/notifications', '/friends', '/leaderboard', '/watch2gether'];

for (const width of [390, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  for (const r of routes) {
    await page.goto(B + r, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    const slug = (r === '/' ? 'root' : r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, ''));
    await page.screenshot({ path: `${OUT}/${slug}-${width}.png`, fullPage: false }).catch(() => {});
  }
}
await browser.close();
console.log('shots done; console errors:', errors.length);
const uniq = [...new Set(errors)].slice(0, 8);
for (const e of uniq) console.log('  ', e.slice(0, 160));
