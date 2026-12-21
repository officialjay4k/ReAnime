import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const B = process.env.B ?? 'http://127.0.0.1:12003';
const OUT = 'docs/parity/2026-12-16';
mkdirSync(OUT, { recursive: true });

const login = await fetch(B + '/api/v1/auth/login', {
method: 'POST',
headers: { 'content-type': 'application/json' },
body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
}).catch(() => null);
const raw = login?.ok ? login.headers.get('set-cookie') || '' : '';
const [name, value] = raw.split(';')[0].split('=');

const browser = await chromium.launch();
const ctx = await browser.newContext();
if (name && value) await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/watch/naruto-bjfend',
'/community', '/schedule', '/news', '/profile/preferences', '/shop', '/xp', '/messages',
'/notifications', '/friends', '/leaderboard', '/watch2gether'];

const report = ['# Parity sweep', '', `Signed in: ${name ? 'yes' : 'no'}. Base ${B}.`, ''];
let overflowed = 0;
for (const width of [390, 768, 1440, 1920]) {
await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
for (const r of routes) {
const before = errors.length;
await page.goto(B + r, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(600);
const m = await page.evaluate(() => ({
scrollWidth: document.documentElement.scrollWidth,
innerWidth: window.innerWidth
}));
const over = m.scrollWidth - m.innerWidth;
if (over > 1) overflowed += 1;
const slug = (r === '/' ? 'root' : r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, ''));
await page.screenshot({ path: `${OUT}/${slug}-${width}.png`, fullPage: false }).catch(() => {});
const fresh = errors.slice(before);
report.push(
`- ${over > 1 ? 'FAIL' : 'ok  '} ${width}px ${r}` +
(over > 1 ? `, overflows by ${over}px` : '') +
(fresh.length ? `, ${fresh.length} console error(s): ${fresh[0].slice(0, 100)}` : '')
);
}
}
await browser.close();
report.push('', overflowed ? `${overflowed} viewport(s) overflow horizontally.` : 'No page overflows its viewport.');
writeFileSync(`${OUT}/REPORT.md`, report.join('\n') + '\n');
console.log(report.join('\n'));
const uniq = [...new Set(errors)].slice(0, 8);
for (const e of uniq) console.log('  console:', e.slice(0, 160));
