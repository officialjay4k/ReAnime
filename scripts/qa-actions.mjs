/**
 * Exercises every API the app calls, on a real deployment, with real sessions.
 *
 *   QA_USER=... QA_PASS=... node scripts/qa-actions.mjs [origin]
 *
 * A throwaway account is created first (its username is prefixed with `qa-`) so
 * write actions do not touch the owner's data, and the report names every call
 * that did not answer the way the UI expects. The account is deleted at the end
 * of the run through `/api/v1/test/account-delete` — no database credential
 * needed — and a crash still sweeps. `DATABASE_URL`, when present, additionally
 * runs scripts/qa-cleanup.mjs to clear leftovers from earlier runs.
 */
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { accountToken, deleteAccount, sweepOnExit } from './lib/qa-account.mjs';

const origin = (process.argv[2] ?? process.env.QA_ORIGIN ?? 'https://ch.4kun.top').replace(
	/\/$/,
	''
);
const ownerUser = process.env.QA_USER ?? '';
const ownerPass = process.env.QA_PASS ?? '';
// Login accepts an email; every public and social endpoint keys on the username.
// Resolving it here keeps the report about the product rather than about the
// harness passing an email to `/public/<name>/profile` and calling the 404 a bug.
const ownerName = await (async () => {
	if (!ownerUser.includes('@')) return ownerUser;
	const res = await fetch(origin + '/api/v1/auth/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier: ownerUser, password: ownerPass })
	});
	if (!res.ok) return ownerUser;
	const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
	const me = await fetch(origin + '/api/v1/user', { headers: { cookie } })
		.then((r) => r.json())
		.catch(() => null);
	return me?.user?.username ?? ownerUser;
})();
const stamp = Date.now().toString(36).slice(-5);
const testUser = `qa-${stamp}`;

/** Session cookie of the throwaway account, captured so the sweep can delete it. */
let sessionCookie = '';
sweepOnExit(origin, () => sessionCookie || accountToken(origin, testUser, testPass));

/**
 * Clears accounts earlier runs left behind. It needs the database credential, so
 * it is best-effort; the account this run creates is deleted through the API
 * instead, which always works.
 */
const sweepLeftovers = (when) => {
	if (process.env.QA_KEEP_ACCOUNT === '1' || !process.env.DATABASE_URL) return;
	const result = spawnSync('node', ['scripts/qa-cleanup.mjs', '--apply'], {
		env: process.env,
		encoding: 'utf8'
	});
	const line = (result.stdout ?? '').split('\n').find((l) => l.startsWith('accounts:')) ?? '';
	console.log(`[${when}] leftover sweep: ${line || result.stderr?.slice(0, 200) || 'no output'}`);
};

/** Deletes the account this run created, so the member table is where it started. */
const sweepOwn = async () => {
	if (process.env.QA_KEEP_ACCOUNT === '1') return;
	sessionCookie ||= await accountToken(origin, testUser, testPass);
	const removed = await deleteAccount(origin, sessionCookie);
	console.log(
		removed ? `deleted ${testUser}` : `${testUser} was not deleted — run scripts/qa-cleanup.mjs`
	);
};
sweepLeftovers('before');
const testEmail = `${testUser}@example.com`;
const testPass = `qa-pass-${stamp}`;

const results = [];
const notes = [];

const browser = await chromium.launch();

/** A cookie-carrying client. `page.request` keeps the session like a browser. */
async function client(label) {
	const context = await browser.newContext();
	const page = await context.newPage();
	return {
		label,
		page,
		async call(name, method, path, body, check) {
			const options = { method, headers: {} };
			if (body !== undefined) {
				options.headers['content-type'] = 'application/json';
				options.data = JSON.stringify(body);
			}
			let res;
			let json = null;
			let text = '';
			try {
				res = await page.request.fetch(origin + path, options);
				text = await res.text();
				try {
					json = JSON.parse(text);
				} catch {
					json = null;
				}
			} catch (error) {
				results.push({
					client: label,
					name,
					path,
					method,
					status: 0,
					ok: false,
					note: String(error.message).slice(0, 120)
				});
				return null;
			}
			const verdict = check ? check(res.status(), json, text) : res.status() < 400;
			results.push({
				client: label,
				name,
				path,
				method,
				status: res.status(),
				ok: Boolean(verdict),
				note: verdict ? '' : (json?.message ?? text).toString().slice(0, 140)
			});
			return { status: res.status(), json, text };
		}
	};
}

const solvedHuman = async (page) => {
	const ch = await (await page.request.get(origin + '/api/v1/auth/human')).json();
	const prefix = '0'.repeat(ch.difficulty ?? 3);
	const enc = new TextEncoder();
	let nonce = 0;
	let digest = '';
	while (nonce < 4_000_000) {
		const buf = await crypto.subtle.digest('SHA-256', enc.encode(`${ch.challenge}:${nonce}`));
		digest = Array.from(new Uint8Array(buf))
			.map((b) => b.toString(16).padStart(2, '0'))
			.join('');
		if (digest.startsWith(prefix)) break;
		nonce++;
	}
	const solved = await (
		await page.request.post(origin + '/api/v1/auth/human', {
			headers: { 'content-type': 'application/json' },
			data: JSON.stringify({ challenge: ch.challenge, nonce: String(nonce) })
		})
	).json();
	return { challenge: solved.challenge ?? ch.challenge, token: solved.token };
};

// ---------------------------------------------------------------- anonymous
const anon = await client('anon');
await anon.call('health', 'GET', '/api/v1/health', undefined, (s, j) => s === 200 && j?.status);
await anon.call(
	'status board',
	'GET',
	'/api/v1/status',
	undefined,
	(s, j) => s === 200 && Array.isArray(j?.services)
);
await anon.call(
	'registration gate',
	'GET',
	'/api/v1/registration',
	undefined,
	(s, j) => s === 200 && typeof j?.requires_code === 'boolean'
);
await anon.call('site notice', 'GET', '/api/v1/site', undefined, (s) => s === 200);
await anon.call('site config', 'GET', '/api/v1/site/config', undefined, (s) => s === 200);
await anon.call('guidelines', 'GET', '/api/v1/guidelines', undefined, (s) => s === 200);
await anon.call('leaderboard', 'GET', '/api/v1/leaderboard', undefined, (s) => s === 200);
await anon.call('online stats', 'GET', '/api/v1/stats/online', undefined, (s) => s === 200);
await anon.call(
	'search',
	'GET',
	'/api/v1/search?q=naruto',
	undefined,
	(s, j) => s === 200 && j !== null
);
await anon.call('search trending', 'GET', '/api/v1/search/trending', undefined, (s) => s === 200);
await anon.call('search filters', 'GET', '/api/v1/search/filters', undefined, (s) => s === 200);
await anon.call('search users', 'GET', '/api/v1/search/users?q=a', undefined, (s) => s === 200);
await anon.call(
	'anime detail',
	'GET',
	'/api/v1/anime/attack-on-titan-p9y2p9',
	undefined,
	(s, j) =>
		s === 200 &&
		(j?.anime_id === 'attack-on-titan-p9y2p9' || j?.data?.anime_id === 'attack-on-titan-p9y2p9')
);
await anon.call(
	'anime comments',
	'GET',
	'/api/v1/anime/attack-on-titan-p9y2p9/comments',
	undefined,
	(s) => s === 200
);
await anon.call(
	'anime rating',
	'GET',
	'/api/v1/anime/attack-on-titan-p9y2p9/rating',
	undefined,
	(s) => s === 200
);
await anon.call(
	'anime characters',
	'GET',
	'/api/v1/anime/attack-on-titan-p9y2p9/characters',
	undefined,
	(s) => s === 200
);
await anon.call(
	'anime recommendations',
	'GET',
	'/api/v1/anime/attack-on-titan-p9y2p9/recommendations',
	undefined,
	(s) => s === 200
);
await anon.call(
	'anime list',
	'GET',
	'/api/v1/anime/list?kind=trending',
	undefined,
	(s, j) => s === 200 && Array.isArray(j?.data)
);
await anon.call(
	'top anime',
	'GET',
	'/api/v1/top/anime?period=week&limit=5',
	undefined,
	(s, j) => s === 200 && Array.isArray(j?.data)
);
await anon.call('home latest', 'GET', '/api/v1/home/latest-aired', undefined, (s) => s === 200);
await anon.call('home new', 'GET', '/api/v1/home/new-on-site', undefined, (s) => s === 200);
await anon.call('home upcoming', 'GET', '/api/v1/home/upcoming', undefined, (s) => s === 200);
await anon.call('schedule', 'GET', '/api/v1/schedule', undefined, (s) => s === 200);
await anon.call('news list', 'GET', '/api/v1/news', undefined, (s) => s === 200);
await anon.call(
	'community categories',
	'GET',
	'/api/v1/community/categories',
	undefined,
	(s) => s === 200
);
await anon.call('community stats', 'GET', '/api/v1/community/stats', undefined, (s) => s === 200);
await anon.call(
	'community trending',
	'GET',
	'/api/v1/community/trending-posts',
	undefined,
	(s) => s === 200
);
await anon.call('community top', 'GET', '/api/v1/community/top-posts', undefined, (s) => s === 200);
await anon.call('community posts', 'GET', '/api/v1/community/posts', undefined, (s) => s === 200);
await anon.call(
	'watch2gether rooms',
	'GET',
	'/api/v1/watch2gether/rooms',
	undefined,
	(s) => s === 200
);
await anon.call('shop', 'GET', '/api/v1/shop', undefined, (s) => s === 200);
await anon.call('frames', 'GET', '/api/v1/frames', undefined, (s) => s === 200);
await anon.call('nameplates', 'GET', '/api/v1/nameplates', undefined, (s) => s === 200);
await anon.call('profile effects', 'GET', '/api/v1/profile-effects', undefined, (s) => s === 200);
await anon.call('stream sources', 'GET', '/api/v1/stream/sources', undefined, (s) => s === 200);
await anon.call('stream providers', 'GET', '/api/v1/stream/providers', undefined, (s) => s === 200);
await anon.call(
	'public profile',
	'GET',
	`/api/v1/public/${ownerName}/profile`,
	undefined,
	(s) => s === 200
);
await anon.call(
	'public watchlist',
	'GET',
	`/api/v1/public/${ownerName}/watchlist`,
	undefined,
	(s) => s === 200
);
await anon.call('public xp', 'GET', `/api/v1/public/${ownerName}/xp`, undefined, (s) => s === 200);
await anon.call(
	'public card',
	'GET',
	`/api/v1/public/${ownerName}/card`,
	undefined,
	(s) => s === 200
);
await anon.call(
	'profile by username',
	'GET',
	`/api/v1/profile/${ownerName}`,
	undefined,
	(s) => s === 200
);

// anonymous guards: these must refuse
await anon.call('guard: /user', 'GET', '/api/v1/user', undefined, (s) => s === 401);
await anon.call('guard: watchlist', 'GET', '/api/v1/watchlist', undefined, (s) => s === 401);
await anon.call('guard: admin users', 'GET', '/api/v1/admin/users', undefined, (s) => s === 401);
await anon.call('guard: quests', 'GET', '/api/v1/quests', undefined, (s) => s === 401);

// ------------------------------------------------------------- new account
const user = await client('new-user');
const human = await solvedHuman(user.page);
const signup = await user.call(
	'signup',
	'POST',
	'/api/v1/auth/signup',
	{ email: testEmail, username: testUser, password: testPass, human },
	(s, j) => s === 200 && j?.success === true
);
const testUserId = signup?.json?.user_id ?? '';
if (signup?.json?.role) notes.push(`new account role: ${signup.json.role}`);
await user.call(
	'me',
	'GET',
	'/api/v1/user',
	undefined,
	(s, j) => s === 200 && j?.user?.username === testUser
);
await user.call('my settings', 'GET', '/api/v1/user/settings', undefined, (s) => s === 200);
await user.call(
	'save settings',
	'PATCH',
	'/api/v1/user/settings',
	{ autoplay: false },
	(s) => s === 200
);
await user.call(
	'save settings back',
	'PATCH',
	'/api/v1/user/settings',
	{ autoplay: true },
	(s) => s === 200
);
await user.call(
	'save profile',
	'PATCH',
	'/api/v1/user/profile',
	{ bio: 'qa pass', title: '' },
	(s) => s === 200
);
await user.call(
	'save profile back',
	'PATCH',
	'/api/v1/user/profile',
	{ bio: '', title: '' },
	(s) => s === 200
);
await user.call('sync read', 'GET', '/api/v1/user/sync', undefined, (s) => s === 200);
await user.call(
	'sync write',
	'POST',
	'/api/v1/user/sync',
	{ progress: [], watchlist: [] },
	(s) => s < 400
);
await user.call('level ups', 'GET', '/api/v1/user/level-ups', undefined, (s) => s === 200);
await user.call('ws ticket', 'GET', '/api/v1/user/ws-ticket', undefined, (s) => s === 200);
await user.call('pfp token', 'GET', '/api/v1/user/pfp-token', undefined, (s) => s === 200);
await user.call('xp overview', 'GET', '/api/v1/user/xp', undefined, (s) => s === 200);
await user.call(
	'watchlist empty',
	'GET',
	'/api/v1/watchlist',
	undefined,
	(s, j) => s === 200 && Array.isArray(j?.data ?? j?.watchlist ?? [])
);
await user.call(
	'watchlist add',
	'POST',
	'/api/v1/watchlist',
	{ anime_id: 'attack-on-titan-p9y2p9', status: 'watching' },
	(s) => s < 400
);
await user.call(
	'watchlist read',
	'GET',
	'/api/v1/watchlist',
	undefined,
	(s, j) => s === 200 && JSON.stringify(j).includes('attack-on-titan')
);
await user.call(
	'watchlist patch',
	'PATCH',
	'/api/v1/watchlist/attack-on-titan-p9y2p9',
	{ status: 'completed', progress: 3 },
	(s) => s < 400
);
await user.call('continue watching', 'GET', '/api/v1/watch/continue', undefined, (s) => s === 200);
await user.call(
	'progress post',
	'POST',
	'/api/v1/watch/progress',
	{ anime_id: 'attack-on-titan-p9y2p9', episode: 1, position: 30, duration: 1400 },
	(s) => s < 400
);
await user.call(
	'progress delete',
	'DELETE',
	'/api/v1/watch/progress?anime_id=attack-on-titan-p9y2p9',
	undefined,
	(s) => s < 400
);
await user.call(
	'watch data',
	'GET',
	'/api/v1/watch/attack-on-titan-p9y2p9',
	undefined,
	(s) => s === 200
);
await user.call('lists empty', 'GET', '/api/v1/lists', undefined, (s) => s === 200);
const list = await user.call(
	'list create',
	'POST',
	'/api/v1/lists',
	{ name: `qa list ${stamp}`, isPublic: false },
	(s, j) => s < 400 && (j?.listId || j?.list?.id || j?.id)
);
const listId = list?.json?.listId ?? list?.json?.list?.id ?? list?.json?.id ?? '';
await user.call('list read', 'GET', `/api/v1/lists/${listId}`, undefined, (s) => s === 200);
await user.call(
	'list item add',
	'POST',
	`/api/v1/lists/${listId}/items`,
	{ anime_id: 'attack-on-titan-p9y2p9' },
	(s) => s < 400
);
await user.call(
	'list item remove',
	'DELETE',
	`/api/v1/lists/${listId}/items`,
	{ anime_id: 'attack-on-titan-p9y2p9' },
	(s) => s < 400
);
await user.call(
	'list rename',
	'PATCH',
	`/api/v1/lists/${listId}`,
	{ name: `qa list ${stamp} b` },
	(s) => s < 400
);
await user.call('list delete', 'DELETE', `/api/v1/lists/${listId}`, undefined, (s) => s < 400);
await user.call('daily card read', 'GET', '/api/v1/card/claim', undefined, (s) => s === 200);
await user.call('daily card claim', 'POST', '/api/v1/card/claim', {}, (s) => s < 400);
await user.call('quests', 'GET', '/api/v1/quests', undefined, (s, j) => s === 200 && j !== null);
await user.call(
	'quests claim',
	'POST',
	'/api/v1/quests/claim',
	{ quest_id: 'watch-3' },
	(s) => s < 400 || s === 404
);
await user.call(
	'shop claim (buy)',
	'POST',
	'/api/v1/user/shop/claim',
	{ item_id: 'frame-neon' },
	(s) => s < 400 || s === 400 || s === 404
);
await user.call('notifications', 'GET', '/api/v1/notifications', undefined, (s) => s === 200);
await user.call(
	'notifications count',
	'GET',
	'/api/v1/notifications/count',
	undefined,
	(s) => s === 200
);
await user.call(
	'notifications mark all',
	'POST',
	'/api/v1/notifications/mark-all-read',
	{},
	(s) => s < 400
);
await user.call('friends', 'GET', '/api/v1/friends', undefined, (s) => s === 200);
await user.call('friend requests', 'GET', '/api/v1/friends/requests', undefined, (s) => s === 200);
await user.call(
	'friend add',
	'POST',
	'/api/v1/friends/add',
	{ username: ownerName },
	(s) => s < 400
);
await user.call(
	'presence grant',
	'GET',
	'/api/v1/friends/presence-grant',
	undefined,
	(s) => s === 200
);
await user.call('messages', 'GET', '/api/v1/messages', undefined, (s) => s === 200);
await user.call(
	'message send',
	'POST',
	'/api/v1/messages/send',
	{ to: ownerName, body: `qa ping ${stamp}` },
	(s) => s < 400
);
await user.call(
	'message thread',
	'GET',
	`/api/v1/messages/thread?user=${ownerName}`,
	undefined,
	(s) => s === 200
);
await user.call('support tickets', 'GET', '/api/v1/support/tickets', undefined, (s) => s === 200);
await user.call(
	'support ticket create',
	'POST',
	'/api/v1/support/tickets',
	{ subject: `qa ${stamp}`, body: 'qa ticket', category: 'other' },
	(s) => s < 400
);
await user.call('requests mine', 'GET', '/api/v1/requests', undefined, (s) => s === 200);
await user.call('requests browse', 'GET', '/api/v1/requests/browse', undefined, (s) => s === 200);
await user.call('invites', 'GET', '/api/v1/invites', undefined, (s) => s === 200);
await user.call(
	'party create',
	'POST',
	'/api/v1/watch2gether/create',
	{ name: `qa party ${stamp}`, anime_id: 'attack-on-titan-p9y2p9', episode: 1 },
	(s) => s < 400
);
await user.call('party list', 'GET', '/api/v1/watch2gether/rooms', undefined, (s) => s === 200);
await user.call('chat messages', 'GET', '/api/v1/chat/messages', undefined, (s) => s === 200);
await user.call(
	'chat send',
	'POST',
	'/api/v1/chat/send',
	{ text: `qa chat ${stamp}` },
	(s) => s < 400
);
await user.call(
	'community post create',
	'POST',
	'/api/v1/community/posts',
	{ title: `qa post ${stamp}`, content: 'qa body', category: 'General' },
	(s) => s < 400
);
await user.call(
	'community post read',
	'GET',
	'/api/v1/community/posts',
	undefined,
	(s) => s === 200
);
await user.call(
	'community unread',
	'GET',
	'/api/v1/community/unread-count',
	undefined,
	(s) => s === 200
);
await user.call(
	'community mark read',
	'POST',
	'/api/v1/community/mark-all-read',
	{},
	(s) => s < 400
);
await user.call(
	'anime comment post',
	'POST',
	'/api/v1/anime/comment',
	{ targetType: 'episode', targetId: 'attack-on-titan-p9y2p9:1', body: `qa comment ${stamp}` },
	(s, j) => s < 400 && (j?.comment?.id || j?.id)
);
await user.call(
	'anime comment list',
	'GET',
	'/api/v1/anime/comments/attack-on-titan-p9y2p9/1',
	undefined,
	(s) => s === 200
);
await user.call(
	'anime rating set',
	'POST',
	'/api/v1/anime/attack-on-titan-p9y2p9/rating',
	{ rating: 9 },
	(s) => s < 400
);
await user.call(
	'password change',
	'POST',
	'/api/v1/user/password',
	{ current: testPass, next: testPass + 'x' },
	(s) => s < 400
);
await user.call(
	'login with new password',
	'POST',
	'/api/v1/auth/login',
	{ identifier: testUser, password: testPass + 'x' },
	(s) => s === 200
);
await user.call(
	'password change back',
	'POST',
	'/api/v1/user/password',
	{ current: testPass + 'x', next: testPass },
	(s) => s < 400
);

// ------------------------------------------------------------- owner / admin
const owner = await client('owner');
await owner.call(
	'login',
	'POST',
	'/api/v1/auth/login',
	{ identifier: ownerUser, password: ownerPass },
	(s) => s === 200
);
await owner.call(
	'admin users',
	'GET',
	'/api/v1/admin/users',
	undefined,
	(s, j) => s === 200 && Array.isArray(j?.users ?? j?.data)
);
await owner.call('admin media', 'GET', '/api/v1/admin/media', undefined, (s) => s === 200);
await owner.call('admin quests', 'GET', '/api/v1/admin/quests', undefined, (s) => s === 200);
await owner.call('admin site', 'GET', '/api/v1/admin/site', undefined, (s) => s === 200);
await owner.call('admin shop', 'GET', '/api/v1/admin/shop', undefined, (s) => s === 200);
await owner.call('admin export', 'GET', '/api/v1/admin/export', undefined, (s) => s === 200);
await owner.call('admin backup', 'GET', '/api/v1/admin/backup', undefined, (s) => s === 200);
await owner.call(
	'admin registration read-back',
	'GET',
	'/api/v1/registration',
	undefined,
	(s) => s === 200
);
await owner.call(
	'owner sees friend request',
	'GET',
	'/api/v1/friends/requests',
	undefined,
	(s) => s === 200
);
await owner.call('owner messages', 'GET', '/api/v1/messages', undefined, (s) => s === 200);
await owner.call(
	'owner notifications',
	'GET',
	'/api/v1/notifications',
	undefined,
	(s) => s === 200
);

await browser.close();

const failed = results.filter((r) => !r.ok);
const lines = [
	'# Action pass',
	'',
	`${origin} — ${results.length} calls, ${failed.length} failed`,
	'',
	'| client | action | call | status | result |',
	'| --- | --- | --- | --- | --- |'
];
for (const r of results) {
	lines.push(
		`| ${r.client} | ${r.name} | \`${r.method} ${r.path}\` | ${r.status} | ${r.ok ? 'ok' : 'FAIL ' + r.note} |`
	);
}
if (notes.length) lines.push('', ...notes.map((n) => `- ${n}`));
console.log(lines.join('\n'));

if (failed.length) {
	// A 403 from /admin/* on a member account is the access control working, not
	// a broken endpoint: separate it so the list stays a defect list.
	const adminGated = failed.filter((r) => r.status === 403 && r.path.startsWith('/api/v1/admin/'));
	const defects = failed.filter((r) => !adminGated.includes(r));
	if (defects.length) {
		console.log('\nFAILURES');
		for (const r of defects)
			console.log(`- [${r.client}] ${r.name} ${r.method} ${r.path} -> ${r.status} ${r.note}`);
	} else {
		console.log('\nno defects');
	}
	if (adminGated.length)
		console.log(
			`\n${adminGated.length} admin call(s) answered 403 — expected unless QA_USER is an admin`
		);
}
console.log(`\ntest account: ${testUser} (id ${testUserId})`);
await sweepOwn();
sweepLeftovers('after');
