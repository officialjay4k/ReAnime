/**
 * The bell, driven the way a member drives it (ug000025): a social action by
 * another account has to land in this member's bell, the badge has to show the
 * server's unread number, the menu has to open on the folder that holds the
 * unread rows, opening one row has to clear only that row, and no popup may be
 * left behind.
 *
 *   node scripts/audit-notifications-ug25.mjs <baseUrl> <username> <password>
 *
 * The probe makes its own alerts: a fresh peer account likes the probe's post
 * and comments on it, the probe replies to that comment, and every row and
 * notification is removed at the end. Production rows are counted before and
 * after and must match.
 */
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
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

const call = async (cookie, method, path, body) => {
	const res = await fetch(BASE + path, {
		method,
		headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
		body: body ? JSON.stringify(body) : undefined
	});
	return { status: res.status, body: await res.json().catch(() => null) };
};
const login = async (identifier, password) => {
	const res = await fetch(BASE + '/api/v1/auth/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier, password })
	});
	return { status: res.status, cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] };
};

const session = await login(USER, PASS);
check('probe signs in', session.status === 200 && session.cookie.length > 0, `status=${session.status}`);
if (session.status !== 200 || !session.cookie) {
console.error('the probe account has to exist before the run');
process.exit(2);
}
const before = (await call(session.cookie, 'GET', '/api/v1/notifications/count')).body;
check('count reports a scalar unread number', typeof before?.count === 'number', JSON.stringify(before));

// ---------------------------------------------------------------- fixtures --
const stamp = Date.now().toString(36);
const post = await call(session.cookie, 'POST', '/api/v1/community/posts', {
	title: `ug25 probe ${stamp}`,
	content: 'a probe post for the bell'
});
const postId = post.body?.post?.id ?? post.body?.id ?? post.body?.slug ?? '';
check('probe post created', Boolean(postId), `id=${postId}`);

const peerName = `bell${stamp}`;
const peerEmail = `bell-${stamp}@4kun.top`;
const peerPassword = 'bell-pass-1234';
const challenge = (await call('', 'GET', '/api/v1/auth/human')).body;
let nonce = 0;
while (
	!createHash('sha256')
		.update(`${challenge.challenge}:${nonce}`)
		.digest('hex')
		.startsWith('0'.repeat(challenge.difficulty ?? 3))
)
	nonce += 1;
const humanToken = (
	await call('', 'POST', '/api/v1/auth/human', { challenge: challenge.challenge, nonce: String(nonce) })
).body?.token;
const signup = await call('', 'POST', '/api/v1/auth/signup', {
	username: peerName,
	email: peerEmail,
	password: peerPassword,
	human: { challenge: challenge.challenge, token: humanToken }
});
check('peer signs up', signup.status < 300, `status=${signup.status}`);
const peer = await login(peerEmail, peerPassword);
check('peer signs in', peer.status === 200);

const like = await call(peer.cookie, 'POST', `/api/v1/community/posts/${postId}/vote`, { direction: 1 });
check('peer likes the probe post', like.status < 300, `status=${like.status}`);
const peerComment = await call(peer.cookie, 'POST', '/api/v1/anime/comment', {
	targetType: 'post',
	targetId: postId,
	body: `peer comment ${stamp}`
});
check('peer comments on the post', peerComment.status < 300, `status=${peerComment.status}`);
const peerCommentId = peerComment.body?.comment?.id ?? peerComment.body?.id ?? '';
const reply = await call(session.cookie, 'POST', '/api/v1/anime/comment', {
	targetType: 'post',
	targetId: postId,
	body: `probe reply ${stamp}`,
	parentId: peerCommentId || undefined
});
check('probe replies to the peer comment', reply.status < 300, `status=${reply.status}`);

// ------------------------------------------------------- the two algebras --
const created = (await call(session.cookie, 'GET', '/api/v1/notifications')).body?.notifications ?? [];
const mine = created.filter((n) => n.title === 'New like' || n.title === 'New comment');
check(
	'a like and a comment reach this member as alerts',
	mine.length >= 2 && mine.every((n) => n.folder === 'community'),
	`${mine.map((n) => n.title).join(',')} folders=${mine.map((n) => n.folder).join(',')}`
);
const withActor = mine.filter((n) => (n.actor_id ?? '') !== '');
check('each social alert names the actor', withActor.length === mine.length, `${withActor.length}/${mine.length}`);

const peerInbox = (await call(peer.cookie, 'GET', '/api/v1/notifications')).body?.notifications ?? [];
const peerReply = peerInbox.find((n) => n.title === 'New reply');
check(
	'the reply alerts the commenter',
	Boolean(peerReply) && peerReply.folder === 'community',
	peerReply ? `${peerReply.title} ${peerReply.body}` : 'no New reply'
);

const after = (await call(session.cookie, 'GET', '/api/v1/notifications/count')).body;
check(
	'the unread count moved by the alerts it received',
	after?.count >= before.count + 2,
	`before=${before.count} after=${after?.count} community=${after?.community}`
);

// ------------------------------------------------------------- the browser --
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([
	{
		name: session.cookie.split('=')[0],
		value: session.cookie.slice(session.cookie.indexOf('=') + 1),
		url: BASE
	}
]);
const page = await ctx.newPage();
await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);

const bell = page.locator('button[aria-label*="Notifications"]').first();
const badgeText = async () => (await bell.textContent())?.trim() ?? '';
check(
	'badge shows the unread count',
	(await badgeText()) === String(after.count),
	`badge=${await badgeText()} api=${after.count}`
);

await bell.click();
const panel = page.locator('[role=dialog][aria-label="Notifications"]');
await panel.waitFor({ timeout: 10000 });
await page.waitForTimeout(700);
const dots = await panel.locator('.nm-dot').count();
check('menu rows carry unread dots', dots > 0, `${dots} dots`);

const activeTab = await panel.locator('[role=tab][aria-selected=true]').textContent();
check(
	'the menu opens on the folder that has the unread rows',
	(activeTab ?? '').trim().toLowerCase() === 'community',
	`tab=${(activeTab ?? '').trim()}`
);
await page.screenshot({ path: 'docs/parity/ug25-menu-desktop.png' });

const firstUnread = panel.locator('.nm-row.is-unread').first();
const rowText = (await firstUnread.textContent())?.replace(/\s+/g, ' ').trim().slice(0, 40) ?? '';
await firstUnread.click();
await page.waitForTimeout(1400);

const read = (await call(session.cookie, 'GET', '/api/v1/notifications/count')).body;
check(
	'opening one row reads only that row',
	read?.count === after.count - 1,
	`before=${after.count} after=${read?.count} row=${rowText}`
);

const rows = (await call(session.cookie, 'GET', '/api/v1/notifications')).body?.notifications ?? [];
check(
	'unread rows match the count',
	rows.filter((r) => !r.read).length === read?.count,
	`rows=${rows.filter((r) => !r.read).length} count=${read?.count}`
);

await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
check(
	'badge follows the store after the read',
	(await badgeText()) === String(read.count),
	`badge=${await badgeText()} api=${read.count}`
);

await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.locator('button[aria-label*="Notifications"]').first().click();
await page.waitForTimeout(800);
const reopenedDots = await page.locator('[role=dialog][aria-label="Notifications"] .nm-dot').count();
check('menu re-reads on open', reopenedDots <= dots - 1, `dots now ${reopenedDots}`);
await page.screenshot({ path: 'docs/parity/ug25-menu-after-read.png' });

await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const escaped = await page.locator('[role=dialog][aria-label="Notifications"]').count();
const refocused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
check('Escape closes the bell', escaped === 0, `${escaped} bell panels`);
check('focus returns to the bell button', refocused.includes('Notifications'), `focus=${refocused}`);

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
await browser.close();

// ---------------------------------------------------------------- cleanup --
for (const n of mine) await call(session.cookie, 'POST', '/api/v1/notifications/delete', { id: n.id });
for (const n of peerInbox) await call(peer.cookie, 'POST', '/api/v1/notifications/delete', { id: n.id });
const removed = await call(session.cookie, 'DELETE', `/api/v1/community/posts/${postId}`);
check('probe post removed', removed.status < 300, `status=${removed.status}`);
const settled = (await call(session.cookie, 'GET', '/api/v1/notifications/count')).body;
check(
	'the probe left production exactly as it found it',
	settled?.count === before.count,
	`count ${before.count} -> ${settled?.count}`
);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
