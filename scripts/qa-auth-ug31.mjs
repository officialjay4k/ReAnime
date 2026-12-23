/**
 * ug000031 end to end: sign in, prove the session outlives the response, survive a
 * hard refresh, sign out, sign in again, and check presence and latency on the way.
 *
 * Credentials come from the environment so no account lives in the repository:
 *   QA_IDENT=... QA_PASS=... node scripts/qa-auth-ug31.mjs
 */
const BASE = process.env.BASE ?? 'https://ch.4kun.top';
const IDENT = process.env.QA_IDENT ?? '';
const PASS = process.env.QA_PASS ?? '';

if (!IDENT || !PASS) {
	console.error('set QA_IDENT and QA_PASS');
	process.exit(2);
}

class Session {
	jar = new Map();
	cookie() {
		return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
	}
	async call(path, init = {}) {
		const started = Date.now();
		const res = await fetch(BASE + path, {
			...init,
			redirect: 'manual',
			headers: { 'content-type': 'application/json', cookie: this.cookie(), ...(init.headers ?? {}) }
		});
		for (const c of res.headers.getSetCookie?.() ?? []) {
			const [pair] = c.split(';');
			const i = pair.indexOf('=');
			const name = pair.slice(0, i);
			const value = pair.slice(i + 1);
			if (!value || /max-age=0/i.test(c)) this.jar.delete(name);
			else this.jar.set(name, value);
		}
		const text = await res.text();
		let body = null;
		try {
			body = JSON.parse(text);
		} catch {
			body = text.slice(0, 120);
		}
		return { status: res.status, body, ms: Date.now() - started, cookie: this.cookie() };
	}
}

const line = (label, value) => console.log(`${label.padEnd(38)} ${value}`);
let failures = 0;
const expect = (label, ok, detail = '') => {
	if (!ok) failures++;
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`);
};

const a = new Session();
console.log('target', BASE);

const before = await a.call('/api/v1/user');
line('user before sign-in', `${before.status} (${before.ms}ms)`);
expect('guest is not signed in', before.status === 401 || before.body?.user == null);

// 1. sign in and answer only once the session is durable
const login = await a.call('/api/v1/auth/login', {
	method: 'POST',
	body: JSON.stringify({ identifier: IDENT, password: PASS })
});
line('POST /auth/login', `${login.status} (${login.ms}ms)`);
expect('login answered ok', login.status === 200 && login.body?.success !== false, JSON.stringify(login.body).slice(0, 160));
const loginId = login.body?.user_id ?? null;
line('login cookie', a.jar.has('project_r_token') ? 'session cookie set' : 'MISSING');
expect('session cookie issued', a.jar.has('project_r_token'));

// 2. the very next request must know the member
const first = await a.call('/api/v1/user');
line('GET /user right after sign-in', `${first.status} (${first.ms}ms)`);
expect('signed in on the next request', first.status === 200 && Boolean(first.body?.user), first.body?.user?.username ?? '');
if (loginId && first.body?.user) expect('same member as the login answer', String(first.body.user.id) === String(loginId));

// 3. a fresh cookie jar with only the cookie: this is what a hard refresh costs
const b = new Session();
b.jar = new Map(a.jar);
const refresh = await b.call('/api/v1/user');
line('GET /user from a fresh connection', `${refresh.status} (${refresh.ms}ms)`);
expect('still signed in after a refresh', refresh.status === 200 && Boolean(refresh.body?.user));

// 4. presence: an authed request is a heartbeat
const online = await b.call('/api/v1/stats/online');
line('GET /stats/online', `${online.status} (${online.ms}ms)`);
line('online now', String(online.body?.online ?? 'n/a'));
expect('online now counts this session', Number(online.body?.online ?? 0) > 0, JSON.stringify(online.body));

// 5. sign out, and out stays out
const out = await b.call('/api/v1/auth/logout', { method: 'POST', body: '{}' });
line('POST /auth/logout', `${out.status} (${out.ms}ms)`);
const afterOut = await b.call('/api/v1/user');
expect('signed out', afterOut.status === 401 || afterOut.body?.user == null, String(afterOut.status));

// 6. sign in twice in a row; the second sign-in must not be pruned by the first
const again = await b.call('/api/v1/auth/login', {
	method: 'POST',
	body: JSON.stringify({ identifier: IDENT, password: PASS })
});
const c = new Session();
c.jar = new Map(b.jar);
const second = await b.call('/api/v1/auth/login', {
	method: 'POST',
	body: JSON.stringify({ identifier: IDENT, password: PASS })
});
const c1 = await b.call('/api/v1/user');
const c2 = await c.call('/api/v1/user');
expect('first session survives a second sign-in', c1.status === 200 && Boolean(c1.body?.user), String(c1.status));
expect('second session works too', c2.status === 200 && Boolean(c2.body?.user), String(c2.status));

// 7. the store path, timed: writes should not sit on a five second failover
const comment = await b.call('/api/v1/comments', {
	method: 'POST',
	body: JSON.stringify({
		target_type: 'anime',
		target_id: 'made-in-abyss-mhbr7c',
		content: `auth latency probe ${Date.now()}`
	})
});
line('POST /comments (write path)', `${comment.status} (${comment.ms}ms)`);
expect('comment write under 2.5s', comment.ms < 2500, `${comment.ms}ms`);
const readBack = await c.call('/api/v1/comments?target_type=anime&target_id=made-in-abyss-mhbr7c');
line('GET /comments (read own write)', `${readBack.status} (${readBack.ms}ms)`);
const rows = readBack.body?.comments ?? readBack.body?.data ?? [];
const found = Array.isArray(rows) && rows.some((row) => String(row.content ?? '').startsWith('auth latency probe'));
expect('second reader sees the write', found, `${rows.length ?? 0} rows`);
if (found && comment.body?.id) {
	await b.call(`/api/v1/comments/${comment.body.id}`, { method: 'DELETE' });
	line('cleanup', 'comment removed');
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
