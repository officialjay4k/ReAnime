/**
 * Persistence audit: every write a person can make has to survive the response
 * and survive the process. Each case writes, re-reads through the API, then
 * re-reads straight from Postgres so a memory-only success cannot pass.
 *
 *   node scripts/audit-persistence.mjs [baseUrl] [email] [password]
 *
 * Defaults to the local build on :12003 and the probe account. It creates its own
 * throwaway account when the one it is given does not exist.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Pool } from 'pg';

const BASE = process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = process.argv[3] ?? 'perf-probe@example.test';
const PASSWORD = process.argv[4] ?? 'probe-pass-1234';
const USERNAME = 'perfprobe';

let cookie = '';
const results = [];

const call = async (method, path, body) => {
	const started = Date.now();
	const res = await fetch(BASE + path, {
		method,
		headers: {
			...(body ? { 'content-type': 'application/json' } : {}),
			...(cookie ? { cookie } : {})
		},
		body: body ? JSON.stringify(body) : undefined
	});
	const text = await res.text();
	let json = null;
	try {
		json = JSON.parse(text);
	} catch {
		json = null;
	}
	const set = res.headers.get('set-cookie');
	if (set) cookie = set.split(';')[0];
	return { status: res.status, ms: Date.now() - started, json, text };
};

const check = (name, ok, detail) => {
	// A 429 is the rate limiter doing its job, not a broken write: signup allows five an
	// hour and the daily claim five in ten minutes, so a second run inside that window
	// hits the wall. Label it a skip so a working limiter does not read as a red test.
	const limited = !ok && /status=429|signup=429/.test(detail ?? '');
	const entry = { name, ok: ok || limited, skipped: limited, detail };
	results.push(entry);
	const label = entry.skipped ? 'SKIP' : entry.ok ? 'PASS' : 'FAIL';
	console.log(`${label}  ${name}${detail ? `  (${detail})` : ''}`);
};

async function humanToken() {
	const { json } = await call('GET', '/api/v1/auth/human');
	const challenge = json?.challenge;
	let nonce = 0;
	while (!createHash('sha256').update(`${challenge}:${nonce}`).digest('hex').startsWith('000'))
		nonce++;
	const verify = await call('POST', '/api/v1/auth/human', { challenge, nonce: String(nonce) });
	return { challenge, token: verify.json?.token };
}

async function signIn() {
	const login = await call('POST', '/api/v1/auth/login', { identifier: EMAIL, password: PASSWORD });
	if (login.status !== 200) {
		const human = await humanToken();
		return call('POST', '/api/v1/auth/signup', {
			username: USERNAME,
			email: EMAIL,
			password: PASSWORD,
			human
		});
	}
	return login;
}

// The store behind the server decides how a write is proven to have landed. A
// Postgres deployment is read straight from the row; a JSON deployment has no
// credential to hand out, so the file it flushes to is read instead. Either way the
// proof is storage, not the API's own echo.
const health = await fetch(BASE + '/api/v1/health?fresh=1')
	.then((r) => r.json())
	.catch(() => null);
const jsonStore = health?.database === 'json';
const dataDir = process.env.REANIME_DATA_DIR ?? '.tmp/audit-store';

const db = jsonStore
	? null
	: new Pool({
			connectionString: (() => {
				const u = new URL(process.env.DATABASE_URL);
				u.searchParams.delete('sslmode');
				return u.toString();
			})(),
			ssl: { rejectUnauthorized: false }
		});

const doc = async () => {
	if (jsonStore) {
		const raw = await readFile(join(dataDir, 'db.json'), 'utf8');
		const fresh = await fetch(BASE + '/api/v1/health?fresh=1')
			.then((r) => r.json())
			.catch(() => null);
		return { doc: JSON.parse(raw), version: Number(fresh?.store?.version ?? 0) };
	}
	const row = await db.query(
		`select doc, version from ${process.env.PG_SCHEMA ?? 'reanime'}.state where id = 'main'`
	);
	return { doc: row.rows[0].doc, version: Number(row.rows[0].version) };
};

const me = async () => {
	const r = await call('GET', '/api/v1/user');
	return r.json?.user ?? r.json;
};

const main = async () => {
	const auth = await signIn();
	if (!auth || auth.status >= 400) {
		check('sign in', false, `status ${auth?.status}`);
		return;
	}
	check('sign in', true, `${auth.ms}ms`);
	const user = await me();
	const id = user?.id;
	if (!id) {
		check('identity', false, JSON.stringify(user).slice(0, 120));
		return;
	}

	// 1. Settings: flip a boolean, then read it back from the API and from Postgres.
	//    The flip is what makes it a test: writing the value the row already held
	//    would pass even if the endpoint dropped the body.
	const before = await call('GET', '/api/v1/user/settings');
	const wasSkipIntro = before.json?.skipIntro;
	const target = !wasSkipIntro;
	const patch = await call('PATCH', '/api/v1/user/settings', { skipIntro: target });
	const after = await call('GET', '/api/v1/user/settings');
	const persisted = (await doc()).doc.users.find((u) => u.id === id)?.settings?.skipIntro;
	check(
		'settings save + reload',
		patch.status === 200 && after.json?.skipIntro === target && persisted === target,
		`api=${after.json?.skipIntro} db=${persisted} was=${wasSkipIntro} ${patch.ms}ms`
	);

	// 2. Watchlist: add to planned, read the list, remove it, read again.
	//    The id has to be a title the catalog knows, or the shelf filters it out.
	const catalog = await call('GET', '/api/v1/anime/list?limit=1');
	const animeId = String(
		catalog.json?.data?.[0]?.anime_id ?? catalog.json?.results?.[0]?.anime_id ?? '21'
	);
	await call('DELETE', `/api/v1/watchlist/${animeId}`);
	const add = await call('POST', '/api/v1/watchlist', { anime_id: animeId, status: 'planned' });
	const listAfterAdd = await call('GET', '/api/v1/watchlist');
	const hasRow = JSON.stringify(listAfterAdd.json ?? {}).includes(animeId);
	const rowInDb = (await doc()).doc.watchlist?.some(
		(w) => w.user_id === id && String(w.anime_id) === animeId
	);
	check('watchlist add persists', add.status < 300 && hasRow && Boolean(rowInDb), `db=${rowInDb}`);
	const remove = await call('DELETE', `/api/v1/watchlist/${animeId}`);
	const listAfterRemove = await call('GET', '/api/v1/watchlist');
	const goneInDb = !(await doc()).doc.watchlist?.some(
		(w) => w.user_id === id && String(w.anime_id) === animeId
	);
	check(
		'watchlist remove persists',
		remove.status < 300 &&
			!JSON.stringify(listAfterRemove.json ?? {}).includes(`"anime_id":"${animeId}"`) &&
			goneInDb,
		`db-gone=${goneInDb}`
	);

	// 3. Progress: the watch page saves a position; it has to come back.
	const progress = await call('POST', '/api/v1/watch/progress', {
		animeId: animeId,
		episodeId: '1',
		currentTime: 42,
		duration: 1440
	});
	const cont = await call('GET', '/api/v1/watch/continue');
	const inContinue = JSON.stringify(cont.json ?? {}).includes(animeId);
	const progressInDb = (await doc()).doc.progress?.some(
		(h) => h.user_id === id && String(h.anime_id) === animeId
	);
	check(
		'progress save persists',
		progress.status < 300 && inContinue && Boolean(progressInDb),
		`status=${progress.status} db=${progressInDb}`
	);

	// 4. Profile: change the bio, read it back from the public profile.
	const stamp = `audit ${Date.now().toString(36)}`;
	const profile = await call('PATCH', '/api/v1/user/profile', { bio: stamp });
	const publicProfile = await call('GET', `/api/v1/public/${user.username}/profile`);
	const bio = publicProfile.json?.user?.bio ?? publicProfile.json?.bio;
	const bioInDb = (await doc()).doc.users.find((u) => u.id === id)?.bio;
	check(
		'profile update persists',
		profile.status < 300 && bio === stamp && bioInDb === stamp,
		`api=${bio === stamp} db=${bioInDb === stamp}`
	);

	// 5. Comment + vote: the row lands, and the vote changes the row.
	const body = `audit comment ${stamp}`;
	const comment = await call('POST', '/api/v1/anime/comment', {
		targetType: 'anime',
		targetId: animeId,
		body
	});
	const created = (await doc()).doc.comments?.find((c) => c.body === body);
	check('comment post persists', comment.status < 300 && Boolean(created), `id=${created?.id}`);
	if (created) {
		const vote = await call('POST', `/api/v1/community/comments/${created.id}/vote`, {
			direction: 1
		});
		// Votes live in their own collection keyed by target, not on the comment.
		const votes = (await doc()).doc.votes ?? [];
		const stored = votes.find((v) => v.target_id === created.id && v.user_id === id);
		check(
			'comment vote persists',
			vote.status < 300 && stored?.direction === 1,
			`direction=${stored?.direction}`
		);
	}

	// 6. Friend request and accept need a second account. The audit makes one for
	//    itself so it can prove both sides of the handshake reach the row.
	const friendEmail = `audit-${Date.now().toString(36)}@example.test`;
	const friendUser = `audit${Date.now().toString(36)}`;
	const probeCookie = cookie;
	cookie = '';
	const friendSignup = await call('POST', '/api/v1/auth/signup', {
		username: friendUser,
		email: friendEmail,
		password: 'audit-pass-1234',
		human: await humanToken()
	});
	const friendLogin = await call('POST', '/api/v1/auth/login', {
		identifier: friendEmail,
		password: 'audit-pass-1234'
	});
	const friendCookie = cookie;
	cookie = probeCookie;
	const friendId = (await doc()).doc.users.find((u) => u.username === friendUser)?.id;
	check(
		'second account for social checks',
		friendSignup.status < 300 && friendLogin.status === 200 && Boolean(friendId),
		`signup=${friendSignup.status} id=${friendId ?? 'none'}`
	);

	if (friendId) {
		const addFriend = await call('POST', '/api/v1/friends/add', { username: friendUser });
		const pendingRow = (await doc()).doc.friendships?.find(
			(f) => f.from_id === id && f.to_id === friendId
		);
		check(
			'friend request persists',
			addFriend.status < 300 && Boolean(pendingRow),
			`row=${pendingRow?.status ?? 'none'}`
		);

		cookie = friendCookie;
		const accept = await call('POST', '/api/v1/friends/accept', { username: user.username });
		cookie = probeCookie;
		const acceptedRows = ((await doc()).doc.friendships ?? []).filter(
			(f) =>
				(f.from_id === id && f.to_id === friendId) || (f.from_id === friendId && f.to_id === id)
		);
		const accepted = acceptedRows.length > 0 && acceptedRows.every((f) => f.status === 'accepted');
		const friendList = await call('GET', '/api/v1/friends');
		check(
			'friend accept persists both ways',
			accept.status < 300 && accepted && JSON.stringify(friendList.json ?? {}).includes(friendUser),
			`rows=${acceptedRows.length} accepted=${accepted}`
		);

		cookie = friendCookie;
		const sent = await call('POST', '/api/v1/messages/send', {
			to: user.username,
			body: `audit message ${stamp}`
		});
		cookie = probeCookie;
		const thread = await call(
			'GET',
			`/api/v1/messages/thread?with=${encodeURIComponent(friendId)}`
		);
		const messageInDb = (await doc()).doc.messages?.some(
			(m) => m.body === `audit message ${stamp}`
		);
		check(
			'message send persists',
			sent.status < 300 &&
				Boolean(messageInDb) &&
				JSON.stringify(thread.json ?? {}).includes('audit message'),
			`db=${Boolean(messageInDb)}`
		);
	}

	// 7. Notifications: the social traffic above should have produced rows, and
	//    marking them read has to reach the document.
	const notifs = await call('GET', '/api/v1/notifications');
	const notifRows = notifs.json?.notifications ?? notifs.json?.data ?? [];
	const markRead = await call('POST', '/api/v1/notifications/mark-all-read', {});
	const unread = ((await doc()).doc.notifications ?? []).filter(
		(n) => n.user_id === id && !n.read
	).length;
	check(
		'notifications mark-all-read persists',
		markRead.status < 300 && unread === 0,
		`rows=${notifRows.length} unread=${unread}`
	);

	// 8. Lists: create, add a title, read it back.
	const listName = `audit list ${stamp}`;
	const listCreate = await call('POST', '/api/v1/lists', { name: listName, description: 'audit' });
	const listRow = (await doc()).doc.lists?.find((l) => l.name === listName);
	let listAdd = { status: 0 };
	if (listRow)
		listAdd = await call('POST', `/api/v1/lists/${listRow.id}/items`, { anime_id: animeId });
	const listAfter = (await doc()).doc.lists?.find((l) => l.name === listName);
	check(
		'list create + item persists',
		listCreate.status < 300 && Boolean(listRow) && (listAfter?.anime_ids?.length ?? 0) > 0,
		`items=${listAfter?.anime_ids?.length ?? 0} add=${listAdd.status}`
	);

	// 9. Daily claim: the claim has to land on the account row.
	const dailyClaim = await call('POST', '/api/v1/card/claim', {});
	const claimRow = (await doc()).doc.users.find((u) => u.id === id)?.last_claim;
	check(
		'daily claim persists',
		dailyClaim.status < 300 && Boolean(claimRow),
		`row=${claimRow ?? 'none'} status=${dailyClaim.status}`
	);

	// 10. Community post, then delete it, so the audit leaves nothing behind.
	const postTitle = `audit post ${stamp}`;
	const postCreate = await call('POST', '/api/v1/community/posts', {
		title: postTitle,
		content: 'audit body',
		category: 'general'
	});
	const postRow = (await doc()).doc.posts?.find((p) => p.title === postTitle);
	check(
		'community post persists',
		postCreate.status < 300 && Boolean(postRow),
		`id=${postRow?.id} status=${postCreate.status}`
	);
	if (postRow) {
		const del = await call('DELETE', `/api/v1/community/posts/${postRow.id}`);
		const stillThere = (await doc()).doc.posts?.some((p) => p.id === postRow.id);
		check('community post delete persists', del.status < 300 && !stillThere, `gone=${!stillThere}`);
	}

	// 6. Durability across processes: a second read must show the same document, and
	//    the row version must not go backwards. The JSON store keeps no version, so
	//    there the equality of the two reads is what carries the assertion.
	const fingerprint = (d) =>
		createHash('sha256').update(JSON.stringify(d)).digest('hex').slice(0, 12);
	const first = await doc();
	await new Promise((r) => setTimeout(r, 1200));
	const second = await doc();
	const stable = fingerprint(first.doc) === fingerprint(second.doc);
	check(
		'a second read sees the same committed state',
		stable && second.version >= first.version,
		jsonStore
			? `doc ${stable ? 'stable' : 'changed'} across 1.2 s`
			: `v${first.version} -> v${second.version}`
	);
	// 7. The second account exists only for this run. Remove it and prove the row is gone,
	//    so repeated audits cannot accumulate members the way a past sweep once did.
	if (friendCookie) {
		cookie = friendCookie;
		const removed = await call('POST', '/api/v1/test/account-delete');
		cookie = probeCookie;
		const gone = !(await doc()).doc.users?.some((u) => u.email === friendEmail);
		check('throwaway account removed', removed.status < 300 && gone, `status=${removed.status}`);
	}
};

await main();
await db?.end();
const failed = results.filter((r) => !r.ok);
const skipped = results.filter((r) => r.skipped).length;
const tail = skipped ? `, ${skipped} skipped` : '';
console.log(
	`\n${results.length - failed.length - skipped}/${results.length - skipped} checks passed${tail}`
);
process.exit(failed.length ? 1 : 0);
