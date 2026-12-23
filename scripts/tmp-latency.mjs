const BASE = process.env.BASE ?? 'https://ch.4kun.top';
const paths = ['/api/v1/community/posts?sort=new&limit=5', '/api/v1/status', '/api/v1/schedule'];
const one = async (p) => {
const t = Date.now();
try {
const r = await fetch(BASE + p);
const b = await r.text();
return { p, status: r.status, ms: Date.now() - t, err: b.slice(0, 120) };
} catch (e) { return { p, status: 0, ms: Date.now() - t, err: String(e).slice(0, 120) }; }
};
console.log('--- sequential x3');
for (let i = 0; i < 3; i++) console.log(await one(paths[i % paths.length]));
console.log('--- concurrent x6');
const out = await Promise.all(Array.from({ length: 6 }, (_, i) => one(paths[i % paths.length])));
out.forEach((o) => console.log(o.p, o.status, o.ms + 'ms', o.status >= 400 ? o.err : ''));
