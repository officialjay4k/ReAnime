// TTFB for a set of routes: first request on a fresh process (cold), then a
// warm series. Reports p50/p95 so a single slow outlier does not hide the shape.
const base = process.argv[2] || 'http://localhost:12003';
const routes = (process.argv[3] || '/home,/schedule,/search,/anime/attack-on-titan-p9y2p9,/watch/attack-on-titan-p9y2p9').split(',');
const runs = Number(process.argv[4] || 7);

const once = async (path) => {
const t = performance.now();
const res = await fetch(base + path, { headers: { 'accept-encoding': 'gzip, br' } });
await res.arrayBuffer();
return performance.now() - t;
};
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((a.length * p) / 100))];

const out = [];
for (const path of routes) {
const cold = await once(path);
const warm = [];
for (let i = 0; i < runs; i++) warm.push(await once(path));
out.push({ path, cold: Math.round(cold), p50: Math.round(pct(warm, 50)), p95: Math.round(pct(warm, 95)) });
}
console.table(out);
