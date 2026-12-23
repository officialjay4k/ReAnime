import { createHash } from 'node:crypto';
const BASE = 'https://ch.4kun.top';
const solve = (c, d) => { for (let n = 0; ; n++) if (createHash('sha256').update(`${c}:${n}`).digest('hex').startsWith('0'.repeat(d))) return String(n); };
async function human() {
const ch = await (await fetch(BASE + '/api/v1/auth/human')).json();
const v = await fetch(BASE + '/api/v1/auth/human', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ challenge: ch.challenge, nonce: solve(ch.challenge, ch.difficulty) }) });
return { challenge: ch.challenge, token: (await v.json()).token };
}
for (let i = 0; i < 3; i++) {
const stamp = Math.random().toString(36).slice(2, 8);
const h = await human();
const t = Date.now();
const r = await fetch(BASE + '/api/v1/auth/signup', {
method: 'POST', headers: { 'content-type': 'application/json' },
body: JSON.stringify({ username: `probe${stamp}`, email: `probe${stamp}@4kun.top`, password: 'probe-pass-12345', human: h })
});
const body = await r.text();
console.log(`try${i}`, r.status, Date.now() - t, 'ms', body.slice(0, 160));
}
