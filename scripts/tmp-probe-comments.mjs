import { createHash } from 'node:crypto';
const BASE = process.env.BASE ?? 'https://ch.4kun.top';
const stamp = Date.now().toString(36);
const email = `peer${stamp}@4kun.top`;
const username = `peer${stamp}`;
const password = 'peer-pass-12345';

const jar = new Map();
const cookieHeader = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
async function call(path, init = {}) {
const started = Date.now();
const res = await fetch(BASE + path, {
...init,
headers: { 'content-type': 'application/json', cookie: cookieHeader(), ...(init.headers ?? {}) }
});
for (const c of res.headers.getSetCookie?.() ?? []) {
const [pair] = c.split(';');
const i = pair.indexOf('=');
jar.set(pair.slice(0, i), pair.slice(i + 1));
}
const text = await res.text();
return { status: res.status, ms: Date.now() - started, body: text };
}
const solve = (chal, diff) => {
for (let n = 0; ; n++) {
if (createHash('sha256').update(`${chal}:${n}`).digest('hex').startsWith('0'.repeat(diff))) return String(n);
}
};

const chal = await call('/api/v1/auth/human');
const { challenge, difficulty } = JSON.parse(chal.body);
const ver = await call('/api/v1/auth/human', {
method: 'POST',
body: JSON.stringify({ challenge, nonce: solve(challenge, difficulty) })
});
const { token } = JSON.parse(ver.body);
const reg = await call('/api/v1/auth/signup', {
method: 'POST',
body: JSON.stringify({ username, email, password, human: { challenge, token } })
});
console.log('signup', reg.status, reg.ms + 'ms', reg.body.slice(0, 160));
if (reg.status >= 400) process.exit(1);

// what does the viewer see for an anime with comments?
const list = await call('/api/v1/anime/21/comments');
console.log('GET anime/21/comments', list.status, list.ms + 'ms', list.body.slice(0, 200));

const post = await call('/api/v1/anime/comment', {
method: 'POST',
body: JSON.stringify({ anime_id: 21, episode: 1, content: `peer probe ${stamp}`, is_spoiler: false })
});
console.log('POST comment', post.status, post.ms + 'ms', post.body.slice(0, 240));

let commentId = null;
try { commentId = JSON.parse(post.body)?.data?.id ?? JSON.parse(post.body)?.id; } catch {}
console.log('comment id', commentId);

if (commentId) {
const vote = await call('/api/v1/community/comments/' + commentId + '/vote', {
method: 'POST', body: JSON.stringify({ value: 1 })
});
console.log('VOTE +1', vote.status, vote.ms + 'ms', vote.body.slice(0, 240));
const vote2 = await call('/api/v1/community/comments/' + commentId + '/vote', {
method: 'POST', body: JSON.stringify({ value: 1 })
});
console.log('VOTE +1 again', vote2.status, vote2.ms + 'ms', vote2.body.slice(0, 240));
const like = await call('/api/v1/anime/comment/like', {
method: 'POST', body: JSON.stringify({ comment_id: commentId })
});
console.log('LIKE', like.status, like.ms + 'ms', like.body.slice(0, 240));
const after = await call('/api/v1/anime/21/comments');
console.log('GET after', after.status, after.ms + 'ms', /"likes":\s*[1-9]/.test(after.body) ? 'likes>0' : 'likes 0', after.body.slice(0, 240));
const del = await call('/api/v1/anime/comment/' + commentId, { method: 'DELETE' });
console.log('DELETE', del.status, del.ms + 'ms', del.body.slice(0, 240));
const gone = await call('/api/v1/anime/21/comments');
console.log('GET after delete', gone.status, gone.ms + 'ms', gone.body.includes(String(commentId)) ? 'STILL THERE' : 'gone');
}
console.log(JSON.stringify({ username, email }));
