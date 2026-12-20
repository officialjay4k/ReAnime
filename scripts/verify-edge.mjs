// Edge-surface smoke test: the routes under /api/edge answer before SvelteKit
// routing, so a page sweep says nothing about them. Run this after a deploy.
//
//   node scripts/verify-edge.mjs https://ch.4kun.top
//   node scripts/verify-edge.mjs http://127.0.0.1:12000
//
// Exits non-zero on the first surface that is missing or misbehaving, because a
// deploy that ships a 404 where the player expects a stream is worse than one
// that fails loudly here.

const base = (process.argv[2] ?? process.env.EDGE_BASE ?? 'http://127.0.0.1:12000').replace(
	/\/$/,
	''
);
const enc = encodeURIComponent;

const MASTER = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const MEDIA = 'https://test-streams.mux.dev/x36xhzz/url_2/193039199_mp4_h264_aac_ld_7.m3u8';

const failures = [];
const pass = (name, detail = '') => console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
const fail = (name, detail) => {
	failures.push(`${name}: ${detail}`);
	console.log(`FAIL  ${name} — ${detail}`);
};

const get = (path, init) => fetch(base + path, { ...init, signal: AbortSignal.timeout(25_000) });

const checkHealth = async () => {
	const res = await get('/api/edge/health');
	if (res.status !== 200) return fail('health', `status ${res.status}`);
	const body = await res.json().catch(() => null);
	if (!body?.ok) return fail('health', 'no ok flag in body');
	pass('health', `runtime ${body.runtime ?? 'unknown'}`);
};

const checkPlaylist = async () => {
	const res = await get(`/api/edge/playlist?u=${enc(MASTER)}`);
	if (res.status !== 200) return fail('playlist', `status ${res.status}`);
	const text = await res.text();
	if (!text.startsWith('#EXTM3U')) return fail('playlist', 'body is not a manifest');
	// A master lists other manifests, and those must recurse through /playlist:
	// relayed through /stream they arrive verbatim and their relative segment URIs
	// resolve against this origin, which is a 404 one level down.
	if (!text.includes('/api/edge/playlist?u=')) {
		return fail('playlist', 'variant manifests were not routed back through /playlist');
	}
	pass('playlist', 'variant manifests recurse through /api/edge/playlist');
};

/** Follow the chain a player follows: master -> variant -> segment. */
const checkChain = async () => {
	const master = await (await get(`/api/edge/playlist?u=${enc(MASTER)}`)).text();
	const variant = master.split('\n').find((l) => l.includes('/api/edge/playlist?u='));
	if (!variant) return fail('chain', 'master carried no variant');

	const mediaRes = await get(variant.trim());
	if (mediaRes.status !== 200) return fail('chain', `variant answered ${mediaRes.status}`);
	const media = await mediaRes.text();
	if (!media.startsWith('#EXTM3U')) return fail('chain', 'variant is not a manifest');
	const segment = media.split('\n').find((l) => l.includes('/api/edge/stream?u='));
	if (!segment) return fail('chain', 'variant carried no proxied segment');

	const segRes = await get(segment.trim(), { headers: { range: 'bytes=0-1499' } });
	if (segRes.status !== 206) return fail('chain', `segment answered ${segRes.status}, not 206`);
	const range = segRes.headers.get('content-range');
	const bytes = (await segRes.arrayBuffer()).byteLength;
	if (!range) return fail('chain', 'no content-range on a 206');
	if (bytes !== 1500) return fail('chain', `asked for 1500 bytes, got ${bytes}`);
	pass('chain', `master → variant → segment, ${range}`);
};

const checkGuards = async () => {
	const priv = await get(`/api/edge/stream?u=${enc('https://127.0.0.1/secret.mp4')}`);
	const privBody = await priv.text();
	if (priv.status === 200 && privBody.length)
		return fail('guard private', 'served a private address');
	pass('guard private', privBody.slice(0, 60));

	const off = await get(`/api/edge/stream?u=${enc('https://evil.example/x.mp4')}`);
	if (off.status === 200 && (await off.text()).length)
		return fail('guard host', 'served an off-list host');
	pass('guard host', 'off-list host refused');
};

const checkSearch = async () => {
	const res = await get('/api/edge/search?q=one&limit=500');
	if (res.status !== 200) return fail('search', `status ${res.status}`);
	const body = await res.json().catch(() => null);
	if (!Array.isArray(body?.results)) return fail('search', 'no results array');
	if (body.results.length > 20)
		return fail('search', `limit 500 returned ${body.results.length} rows`);
	pass('search', `${body.results.length} rows for limit=500`);
};

for (const check of [checkHealth, checkPlaylist, checkChain, checkGuards, checkSearch]) {
	try {
		await check();
	} catch (err) {
		fail(check.name, err?.message ?? String(err));
	}
}

if (failures.length) {
	console.error(`\n${failures.length} edge surface(s) failing against ${base}`);
	process.exit(1);
}
console.log(`\nedge surface healthy on ${base}`);
