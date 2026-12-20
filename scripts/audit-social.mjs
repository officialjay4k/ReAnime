/**
 * Social surfaces, driven the way a member drives them: a message typed into
 * the box and reloaded, a friend request accepted from the list, notifications
 * cleared with the button. The API checks live in audit-persistence.mjs; this
 * one fails if the wiring between a control and the store is missing.
 *
 *   node scripts/audit-social.mjs [baseUrl] [email] [password]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = process.argv[3] ?? 'perf-probe@example.test';
const PASSWORD = process.argv[4] ?? 'probe-pass-1234';

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);
};

const asUser = async (email, password) => {
	const res = await fetch(BASE + '/api/v1/auth/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier: email, password })
	});
	return { cookie: (res.headers.get('set-cookie') ?? '').split(';')[0], status: res.status };
};

const call = async (cookie, method, path, body) => {
	const res = await fetch(BASE + path, {
		method,
		headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie },
		body: body ? JSON.stringify(body) : undefined
	});
	return { status: res.status, json: await res.json().catch(() => null) };
};

const probe = await asUser(EMAIL, PASSWORD);
check('probe signs in', probe.status === 200);
const probeUser = (await call(probe.cookie, 'GET', '/api/v1/user')).json?.user;
const username = probeUser?.username ?? '';

// A second account, made fresh each run, so the friend and message rows are new.
const stamp = Date.now().toString(36);
const peerName = `soc${stamp}`;
const peerEmail = `soc-${stamp}@example.test`;
const peerPassword = 'soc-pass-1234';
import { createHash } from 'node:crypto';
const chal = (await call('', 'GET', '/api/v1/auth/human')).json;
let nonce = 0;
while (
	!createHash('sha256')
		.update(`${chal.challenge}:${nonce}`)
		.digest('hex')
		.startsWith('0'.repeat(chal.difficulty ?? 3))
)
	nonce += 1;
const humanToken = (
	await call('', 'POST', '/api/v1/auth/human', { challenge: chal.challenge, nonce: String(nonce) })
).json?.token;
const signupRes = await fetch(BASE + '/api/v1/auth/signup', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({
		username: peerName,
		email: peerEmail,
		password: peerPassword,
		human: { challenge: chal.challenge, token: humanToken }
	})
});
check('peer signs up', signupRes.status < 300, `status=${signupRes.status}`);
const peer = await asUser(peerEmail, peerPassword);
check('peer signs up and in', peer.status === 200, peerName);

// The peer asks; the probe accepts from the friends page.
await call(peer.cookie, 'POST', '/api/v1/friends/add', { username });
const inbox = (await call(probe.cookie, 'GET', '/api/v1/friends/requests')).json;
check(
	'the request reaches the inbox',
	JSON.stringify(inbox ?? {}).includes(peerName),
	`requests=${JSON.stringify(inbox).slice(0, 90)}`
);

const { chromium } = await import('playwright');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([
	{
		name: probe.cookie.split('=')[0],
		value: probe.cookie.slice(probe.cookie.indexOf('=') + 1),
		domain: '127.0.0.1',
		path: '/'
	}
]);
const page = await ctx.newPage();

// 1. Friends: accept through the button, then confirm the list shows the friend.
await page.goto(BASE + '/friends', { waitUntil: 'networkidle' });
// Requests sit behind their own tab, so open it before looking for the button.
const requestsTab = page.locator('button[aria-pressed]', { hasText: 'Requests' }).first();
if (await requestsTab.count()) {
	await requestsTab.click();
	await page.waitForTimeout(500);
}
const acceptBtn = page.locator('button', { hasText: 'Accept' }).first();
if (await acceptBtn.count()) {
	await acceptBtn.click();
	await page.waitForTimeout(900);
}
const friendsHtml = await page.evaluate(() => document.documentElement.outerHTML);
const friendsApi = (await call(probe.cookie, 'GET', '/api/v1/friends')).json;
check(
	'friend accept works from the page',
	JSON.stringify(friendsApi ?? {}).includes(peerName) && friendsHtml.includes(peerName),
	`api=${JSON.stringify(friendsApi ?? {}).includes(peerName)} dom=${friendsHtml.includes(peerName)}`
);

// 2. Messages: type into the box, send, reload, and look for the text again.
const line = `hello from the audit ${stamp}`;
await page.goto(BASE + `/messages?to=${peerName}`, { waitUntil: 'networkidle' });
const box = page.locator('input[placeholder="Write a message…"]');
await box.fill(line);
await box.press('Enter');
await page.waitForTimeout(1200);
const afterSend = await page.evaluate(() => document.body.innerText);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const afterReload = await page.evaluate(() => document.body.innerText);
check(
	'message sends and survives reload',
	afterSend.includes(line) && afterReload.includes(line),
	`sent=${afterSend.includes(line)} reloaded=${afterReload.includes(line)}`
);
const convRow = await page.evaluate(() => document.body.innerText.includes('Messages'));
check('conversation sidebar renders', convRow, `sidebar=${convRow}`);

// 3. Notifications: the accept and the message should have produced rows, and the
//    button has to clear the unread count.
await page.goto(BASE + '/notifications', { waitUntil: 'networkidle' });
const beforeCount = (await call(probe.cookie, 'GET', '/api/v1/notifications/count')).json;
const markAll = page.locator('button', { hasText: 'Mark all read' }).first();
if ((await markAll.count()) && (await markAll.isEnabled())) {
	await markAll.click();
	await page.waitForTimeout(900);
}
const afterCount = (await call(probe.cookie, 'GET', '/api/v1/notifications/count')).json;
const unreadBefore = Number(beforeCount?.total ?? 0);
const unreadAfter = Number(afterCount?.total ?? 0);
check(
	'notifications mark-all-read works from the page',
	unreadAfter === 0,
	`before=${unreadBefore} after=${unreadAfter}`
);

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
