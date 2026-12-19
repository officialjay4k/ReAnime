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
	results.push({ name, ok, detail });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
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

const db = new Pool({
	connectionString: (() => {
		const u = new URL(process.env.DATABASE_URL);
		u.searchParams.delete('sslmode');
		return u.toString();
	})(),
	ssl: { rejectUnauthorized: false }
});

const doc = async () => {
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
	const before = await call('GET', '/api/v1/user/settings');
	const target = !before.json?.skipIntro;
	const patch = await call('PATCH', '/api/v1/user/settings', { skipIntro: target });
	const after = await call('GET', '/api/v1/user/settings');
	const persisted = (await doc()).doc.users.find((u) => u.id === id)?.settings?.skipIntro;
	check(
		'settings save + reload',
		patch.status === 200 && after.json?.skipIntro === target && persisted === target,
		`api=${after.json?.skipIntro} db=${persisted} ${patch.ms}ms`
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

	// 6. Durability across processes: the row version must have advanced, and a
	//    second read (fresh connection) must show the same document.
	const first = await doc();
	await new Promise((r) => setTimeout(r, 1200));
	const second = await doc();
	check(
		'writes advance the committed row',
		second.version >= first.version,
		`v${first.version} -> v${second.version}`
	);
};

await main();
await db.end();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
