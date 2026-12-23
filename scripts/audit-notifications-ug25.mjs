/**
 * The bell, driven the way a member drives it (ug000025): the badge has to show
 * the server's unread number, the menu has to re-read on open, opening one row
 * has to clear only that row, and no popup may be left behind.
 *
 *   node scripts/audit-notifications-ug25.mjs <baseUrl> <username> <password>
 *
 * The probe reads one real notice; it never marks the whole inbox.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'https://ch.4kun.top';
const USER = process.argv[3];
const PASS = process.argv[4];
if (!USER || !PASS) {
console.error('usage: node scripts/audit-notifications-ug25.mjs <baseUrl> <username> <password>');
process.exit(2);
}

mkdirSync('docs/parity', { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
results.push({ name, ok, detail });
console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

const login = await fetch(BASE + '/api/v1/auth/login', {
method: 'POST',
headers: { 'content-type': 'application/json' },
body: JSON.stringify({ identifier: USER, password: PASS })
});
const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
check('probe signs in', login.status === 200 && cookie.length > 0, `status=${login.status}`);
const api = async (path, method = 'GET') => {
const res = await fetch(BASE + path, { method, headers: { cookie } });
return { status: res.status, body: await res.json().catch(() => null) };
};

const before = await api('/api/v1/notifications/count');
check('count reports a scalar unread number', typeof before.body?.count === 'number', JSON.stringify(before.body));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE }]);
const page = await ctx.newPage();
await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);

const bell = page.locator('button[aria-label*="Notifications"]').first();
const badgeText = async () => (await bell.textContent())?.trim() ?? '';
check(
'badge shows the unread count',
(await badgeText()) === String(before.body.count),
`badge=${await badgeText()} api=${before.body.count}`
);

await bell.click();
await page.waitForSelector('[role=dialog][aria-label="Notifications"]', { timeout: 10000 });
await page.waitForTimeout(600);
const dots = await page.locator('[role=dialog][aria-label="Notifications"] .nm-dot').count();
check('menu rows carry unread dots', dots > 0, `${dots} dots`);
await page.screenshot({ path: 'docs/parity/ug25-menu-desktop.png' });

const firstUnread = page.locator('[role=dialog][aria-label="Notifications"] .nm-row.is-unread').first();
const rowId = await firstUnread.evaluate((el) => el.getAttribute('data-id') ?? '');
const rowText = (await firstUnread.textContent())?.replace(/\s+/g, ' ').trim().slice(0, 40) ?? '';
await firstUnread.click();
await page.waitForTimeout(1200);

const after = await api('/api/v1/notifications/count');
check(
'opening one row reads only that row',
after.body?.count === before.body.count - 1,
`before=${before.body.count} after=${after.body?.count} row=${rowId || rowText}`
);

const list = await api('/api/v1/notifications');
const rows = list.body?.notifications ?? [];
const unreadRows = rows.filter((r) => !r.read).length;
check('unread rows match the count', unreadRows === after.body?.count, `rows=${unreadRows} count=${after.body?.count}`);

await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
check(
'badge follows the store after the read',
(await badgeText()) === String(after.body?.count),
`badge=${await badgeText()} api=${after.body?.count}`
);

await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await page.locator('button[aria-label*="Notifications"]').first().click();
await page.waitForTimeout(700);
const reopenedDots = await page.locator('[role=dialog][aria-label="Notifications"] .nm-dot').count();
check('menu re-reads on open', reopenedDots <= dots - 1, `dots now ${reopenedDots}`);
await page.screenshot({ path: 'docs/parity/ug25-menu-after-read.png' });

// Escape shuts the bell and hands focus back to its button.
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const escaped = await page.locator('[role=dialog][aria-label="Notifications"]').count();
const refocused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
check('Escape closes the bell', escaped === 0, `${escaped} bell panels`);
check('focus returns to the bell button', refocused.includes('Notifications'), `focus=${refocused}`);

// One popup at a time: opening the account menu closes the bell.
await page.locator('button[aria-label*="Notifications"]').first().click();
await page.waitForTimeout(400);
const openedAgain = await page.locator('[role=dialog][aria-label="Notifications"]').count();
await page.locator('button[aria-label="User Menu"]').first().click();
await page.waitForTimeout(500);
const stacked = await page.locator('[role=dialog][aria-label="Notifications"]').count();
check(
'bell panel does not stack with the account menu',
openedAgain === 1 && stacked === 0,
`opened=${openedAgain} afterUserMenu=${stacked}`
);
await page.keyboard.press('Escape');

const failed = results.filter((r) => !r.ok);
await browser.close();
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
