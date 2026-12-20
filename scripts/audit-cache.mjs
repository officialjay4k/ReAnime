/**
 * Guard the one header that breaks a site after every deploy.
 *
 *   AUDIT_BASE=https://ch.4kun.top node scripts/audit-cache.mjs
 *
 * A document cached in the browser outlives the build that made it: the next
 * deploy renames every chunk, and the stale shell asks for files that no longer
 * exist, so the page renders half-hydrated until the cache expires. This walks
 * a handful of routes and fails if any of them is storable, or if a hashed asset
 * under /_app/immutable is not immutable.
 */
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:12003';
const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/schedule', '/news', '/login'];

const failures = [];

const header = (res, name) => (res.headers.get(name) ?? '').toLowerCase();

/** `public, max-age=14400` is the shape of the bug; `no-cache` is the fix. */
function checkDocument(route, res, body) {
	const cc = header(res, 'cache-control');
	const cdn = header(res, 'cloudflare-cdn-cache-control') || header(res, 'cdn-cache-control');
	const cfStatus = header(res, 'cf-cache-status');
	const maxAge = /max-age=(\d+)/.exec(cc)?.[1];

	if (maxAge && Number(maxAge) > 0) {
		failures.push(`${route}: document is storable (cache-control: ${cc})`);
	}
	if (!cc.includes('no-cache') && !cc.includes('no-store')) {
		failures.push(`${route}: document has no revalidation directive (cache-control: ${cc || 'absent'})`);
	}
	if (!cdn.includes('no-store')) {
		failures.push(`${route}: edge may store the document (cdn-cache-control: ${cdn || 'absent'})`);
	}
	if (cfStatus === 'HIT') {
		failures.push(`${route}: served from the edge cache (cf-cache-status: HIT)`);
	}

	const asset = /\/_app\/immutable\/[^"']+\.(?:js|css)/.exec(body)?.[0];
	return { cc, cdn, cfStatus, asset };
}

async function checkAsset(path) {
	const res = await fetch(BASE + path, { headers: { accept: '*/*' } });
	const cc = header(res, 'cache-control');
	const ok = res.ok && cc.includes('immutable') && /max-age=(\d+)/.test(cc) && Number(/max-age=(\d+)/.exec(cc)[1]) >= 86400;
	console.log(`${ok ? 'PASS' : 'FAIL'}  asset ${path.slice(0, 52).padEnd(54)} ${cc || 'no cache-control'}`);
	if (!ok) failures.push(`${path}: hashed asset is not immutable (${cc || 'absent'}, status ${res.status})`);
}

let assetChecked = false;
for (const route of routes) {
	const res = await fetch(BASE + route, {
		headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': 'reanime-cache-audit' },
		redirect: 'manual'
	});
	const body = res.status < 300 ? await res.text() : '';
	const { cc, cdn, cfStatus, asset } = checkDocument(route, res, body);
	console.log(
		`PASS  ${route.padEnd(24)} ${res.status}  ${cc || '(none)'}  edge=${cdn || '(none)'}` +
			(cfStatus ? `  cf=${cfStatus}` : '')
	);
	if (asset && !assetChecked) {
		await checkAsset(asset);
		assetChecked = true;
	}
}

if (failures.length) {
	console.log(`\n${failures.length} problem(s):`);
	for (const line of failures) console.log(`  - ${line}`);
	process.exit(1);
}
console.log('\nall documents revalidate; hashed assets are immutable');
