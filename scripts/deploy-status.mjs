/**
 * Answers one question: is the live site running this checkout?
 *
 * Each marker below is something a specific commit introduced, so a missing
 * marker names the commit that has not been deployed. Vercel deploys on push to
 * `main`; when a push does not appear here, the build failed or the project is
 * paused, and the dashboard's Deployments tab has the reason.
 *
 *   node scripts/deploy-status.mjs [origin]
 */

const origin = (process.argv[2] ?? 'https://ch.4kun.top').replace(/\/$/, '');

const markers = [
	{
		name: 'admin API',
		commit: '2a74376',
		path: '/api/v1/admin/users',
		expect: (res, body) => res.status === 401 || /Not signed in|Admins only/.test(body)
	},
	{
		name: 'news views in the document',
		commit: '2a74376',
		path: '/api/v1/health',
		expect: (res, body) => res.ok && !/news-views/.test(body)
	},
	{
		name: 'streaming edge (/media route)',
		commit: '572352c',
		path: '/media/__probe__',
		expect: (res) => res.headers.get('content-type')?.includes('text/plain') === true
	},
	{
		name: '/login alias',
		commit: '0948815',
		path: '/login',
		expect: (res) => res.status === 307 || res.status === 308
	},
	{
		// The ban, moderation and request-queue endpoints landed together; an
		// anonymous read answers 401 once they exist and 404 before.
		name: 'admin moderation API',
		commit: '89ebc9c',
		path: '/api/v1/admin/requests',
		expect: (res) => res.status === 401 || res.status === 403
	}
];

let stale = 0;
for (const marker of markers) {
	const url = origin + marker.path;
	try {
		const res = await fetch(url, { redirect: 'manual' });
		const body = await res.text();
		const ok = marker.expect(res, body);
		if (!ok) stale += 1;
		console.log(
			`${ok ? 'live ' : 'MISS '} ${marker.name.padEnd(32)} ${marker.path} (${res.status}) ${ok ? '' : `— needs ${marker.commit}`}`
		);
	} catch (error) {
		stale += 1;
		console.log(`FAIL ${marker.name.padEnd(32)} ${url} — ${error.message}`);
	}
}

console.log(
	stale === 0
		? `\n${origin} is running the latest build.`
		: `\n${origin} is behind: ${stale} marker(s) missing. Check the Deployments tab for a failed build.`
);
process.exit(stale === 0 ? 0 : 1);
