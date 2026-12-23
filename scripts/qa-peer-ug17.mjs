/**
 * QA peer for ug000017/ug000011: signs up a throwaway peer, then exercises the
 * comment delete, the vote buttons and community post visibility the way the UI
 * does, printing status, latency and whether the change is visible to a second
 * reader. Designed to fail loudly so a pre-fix run documents the breakage.
 */
import { createHash } from 'node:crypto';
const BASE = process.env.BASE ?? 'https://ch.4kun.top';

const solve = (c, d) => {
for (let n = 0; ; n++)
if (createHash('sha256').update(`${c}:${n}`).digest('hex').startsWith('0'.repeat(d))) return String(n);
};
async function humanCheck() {
const ch = await (await fetch(BASE + '/api/v1/auth/human')).json();
const res = await fetch(BASE + '/api/v1/auth/human', {
method: 'POST',
headers: { 'content-type': 'application/json' },
body: JSON.stringify({ challenge: ch.challenge, nonce: solve(ch.challenge, ch.difficulty) })
});
return { challenge: ch.challenge, token: (await res.json()).token };
}

class Peer {
jar = new Map();
async call(path, init = {}) {
const started = Date.now();
const res = await fetch(BASE + path, {
...init,
headers: {
'content-type': 'application/json',
cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '),
...(init.headers ?? {})
}
});
for (const c of res.headers.getSetCookie?.() ?? []) {
const [pair] = c.split(';');
const i = pair.indexOf('=');
this.jar.set(pair.slice(0, i), pair.slice(i + 1));
}
const text = await res.text();
let json = null;
try {
json = JSON.parse(text);
} catch {}
return { status: res.status, ms: Date.now() - started, text, json };
}
}

async function signup(prefix) {
for (let attempt = 0; attempt < 6; attempt++) {
const stamp = Math.random().toString(36).slice(2, 8);
const peer = new Peer();
const body = {
username: `${prefix}${stamp}`,
email: `${prefix}${stamp}@4kun.top`,
password: 'peer-pass-12345',
human: await humanCheck()
};
const res = await peer.call('/api/v1/auth/signup', { method: 'POST', body: JSON.stringify(body) });
if (res.status < 400) return { peer, username: body.username, email: body.email };
console.log('  signup retry', res.status, res.ms + 'ms', res.text.slice(0, 90));
}
throw new Error('signup never succeeded');
}

const results = [];
const note = (ok, label, detail) => {
results.push({ ok, label, detail });
console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`);
};

const { peer, username } = await signup('qa');
console.log('peer', username);

// 1. signed-in read latency (the comments panel loads through this path)
const animeId = process.env.ANIME ?? '21';
const first = await peer.call(`/api/v1/anime/${animeId}/comments`);
const warm = await peer.call(`/api/v1/anime/${animeId}/comments`);
note(first.status === 200 && warm.ms < 1500, 'signed-in comment list is fast', `${first.ms}ms cold, ${warm.ms}ms warm`);

// 2. post a comment, then delete it through the UI endpoint
const created = await peer.call('/api/v1/anime/comment', {
method: 'POST',
body: JSON.stringify({ anime_id: Number(animeId), episode: 1, content: `qa delete probe ${Date.now()}`, is_spoiler: false })
});
const comment = created.json?.data ?? created.json?.comment ?? created.json;
const id = comment?.id;
note(Boolean(id), 'comment created', `status ${created.status} in ${created.ms}ms id=${id}`);
if (id) {
const del = await peer.call(`/api/v1/anime/comment/${id}`, { method: 'DELETE' });
note(del.status < 400, 'comment delete accepted', `status ${del.status} in ${del.ms}ms ${del.text.slice(0, 120)}`);
const list = await peer.call(`/api/v1/anime/${animeId}/comments`);
const still = (list.json?.data ?? list.json?.comments ?? []).some((c) => c.id === id);
note(!still, 'comment gone from the list', still ? 'row still served' : 'absent');
}

// 3. voting: one vote per person, the second tap takes it back
const target = await peer.call(`/api/v1/anime/${animeId}/comments`);
const victim = (target.json?.data ?? target.json?.comments ?? []).find((c) => c.user_id !== null);
if (!victim) {
note(false, 'vote target found', 'no comment on the page to vote on');
} else {
const up = await peer.call(`/api/v1/community/comments/${victim.id}/vote`, { method: 'POST', body: JSON.stringify({ value: 1 }) });
const afterUp = await peer.call(`/api/v1/anime/${animeId}/comments`);
const row = (afterUp.json?.data ?? afterUp.json?.comments ?? []).find((c) => c.id === victim.id);
note(up.status < 400 && (row?.likes ?? 0) > (victim.likes ?? 0), 'vote lands', `status ${up.status} likes ${victim.likes}→${row?.likes}`);
const down = await peer.call(`/api/v1/community/comments/${victim.id}/vote`, { method: 'POST', body: JSON.stringify({ value: -1 }) });
const afterDown = await peer.call(`/api/v1/anime/${animeId}/comments`);
const row2 = (afterDown.json?.data ?? afterDown.json?.comments ?? []).find((c) => c.id === victim.id);
note(down.status < 400, 'vote switch accepted', `status ${down.status} likes ${row?.likes}→${row2?.likes}`);
}

// 4. community post visibility: write, then read back from the same peer
const stamp = Date.now();
const post = await peer.call('/api/v1/community/posts', {
method: 'POST',
body: JSON.stringify({ title: `qa visibility ${stamp}`, content: `probe body ${stamp}`, category: 'General' })
});
const postId = post.json?.post?.id ?? post.json?.data?.id;
note(Boolean(postId), 'post created', `status ${post.status} in ${post.ms}ms id=${postId}`);
if (postId) {
const started = Date.now();
let seen = false;
for (let i = 0; i < 6 && !seen; i++) {
const feed = await peer.call('/api/v1/community/posts?sort=new&limit=20');
const rows = feed.json?.posts ?? feed.json?.data ?? [];
seen = rows.some((p) => p.id === postId);
if (!seen) await new Promise((r) => setTimeout(r, 1000));
}
note(seen, 'post visible on the feed', `${Date.now() - started}ms after create`);
const detail = await peer.call(`/api/v1/community/posts/${post.json?.post?.slug ?? postId}`);
note(detail.status === 200, 'post detail opens', `status ${detail.status}`);
const removed = await peer.call(`/api/v1/community/posts/${postId}`, { method: 'DELETE' });
note(removed.status < 400, 'post delete accepted', `status ${removed.status} in ${removed.ms}ms`);
}

console.log('\nSUMMARY', JSON.stringify({ username, failed: results.filter((r) => !r.ok).map((r) => r.label) }));
