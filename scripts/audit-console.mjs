/**
 * Console sweep: loads every route signed in and reports console errors, page
 * exceptions and failed requests. A page that renders fine while logging an
 * exception is still broken for anyone watching, and a 404 on an asset is a
 * missing image the screenshot pass cannot see.
 *
 *   node scripts/audit-console.mjs [baseUrl]
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? process.env.AUDIT_BASE ?? 'http://127.0.0.1:12003';
const EMAIL = process.env.AUDIT_EMAIL ?? 'perf-probe@example.test';
const PASSWORD = process.env.AUDIT_PASSWORD ?? 'probe-pass-1234';

const login = await fetch(BASE + '/api/v1/auth/login', {
method: 'POST',
headers: { 'content-type': 'application/json' },
body: JSON.stringify({ identifier: EMAIL, password: PASSWORD })
});
if (!login.ok) {
console.error('could not sign in:', login.status);
process.exit(1);
}
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');

const routes = [
'/',
'/home',
'/search?q=naruto',
'/schedule',
'/news',
'/community',
'/anime/naruto-bjfend',
'/watchlist',
'/lists',
'/profile',
'/profile/preferences',
'/settings',
'/shop',
'/quests',
'/xp',
'/leaderboard',
'/notifications',
'/friends',
'/messages',
'/watch2gether',
'/requests',
'/guides',
'/support',
'/continue-watching'
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();

let problems = 0;
for (const route of routes) {
const errors = [];
const failed = [];
const onConsole = (msg) => {
if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
};
const onPageError = (err) => errors.push(`exception: ${err.message}`.slice(0, 200));
const onResponse = (res) => {
if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
};
page.on('console', onConsole);
page.on('pageerror', onPageError);
page.on('response', onResponse);
await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => {});
await page.waitForTimeout(500);
page.off('console', onConsole);
page.off('pageerror', onPageError);
page.off('response', onResponse);
const real = errors.filter((line) => !/favicon|ResizeObserver/i.test(line));
if (real.length || failed.length) {
problems++;
console.log(`FAIL  ${route}`);
for (const line of real.slice(0, 4)) console.log('   console:', line);
for (const line of failed.slice(0, 4)) console.log('   request:', line);
} else {
console.log(`PASS  ${route}`);
}
}

await browser.close();
console.log(problems === 0 ? '\nno console errors' : `\n${problems} routes with errors`);
process.exit(problems === 0 ? 0 : 1);
