#!/usr/bin/env node
/**
 * Prove that what a visitor gets is this build, and that every file the document
 * asks for exists.
 *
 * A visitor once received HTML whose modulepreload chunks all answered 404: the
 * worker had been hand-deployed weeks earlier while the asset store had moved on,
 * and nothing checked the pair. So this reads the live document, follows every
 * `/_app/immutable/…` reference it names (modulepreload links as well as script
 * and stylesheet tags, because those are what the browser fetches first), and
 * compares the live build's commit with this checkout.
 *
 *   node scripts/verify-deploy.mjs                      # https://ch.4kun.top
 *   node scripts/verify-deploy.mjs --url http://127.0.0.1:12007
 *   node scripts/verify-deploy.mjs --allow-stale        # chunks only
 */
import { execSync } from 'node:child_process';

const arg = process.argv.slice(2);
const flag = (name, fallback) => {
	const i = arg.indexOf(`--${name}`);
	return i === -1 ? fallback : arg[i + 1];
};
const base = (flag('url', 'https://ch.4kun.top') ?? '').replace(/\/$/, '');
const allowStale = arg.includes('--allow-stale');

const localCommit = (() => {
	try {
		return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
	} catch {
		return null;
	}
})();

const failures = [];
const notes = [];

const get = async (path) => {
	const res = await fetch(`${base}${path}`, { headers: { 'cache-control': 'no-cache' } });
	return res;
};

/**
 * A brand-new asset can answer 404 for a few seconds after the deploy: the Worker
 * already serves the new document while the asset store is still handing the file
 * to every colo. That window used to fail the deploy job even though the site was
 * fine a minute later, so chunk lookups retry with a short backoff.
 */
const getAsset = async (path, tries = 6, waitMs = 1500) => {
	let res = await get(path);
	for (let i = 1; i < tries && res.status === 404; i++) {
		await new Promise((resolve) => setTimeout(resolve, waitMs * i));
		res = await get(path);
	}
	return res;
};

// 1. The health answer says which build is serving. A fresh upload reaches every edge
// over a couple of minutes, so a health answer that still names the previous commit is
// polled, not failed: the deploy at 542b01e went green only after this window.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let health = null;
for (let attempt = 0; attempt < 20; attempt++) {
	try {
		const res = await get('/api/v1/health?fresh=1');
		health = await res.json();
	} catch (err) {
		health = null;
	}
	if (!localCommit || health?.build?.commit === localCommit || attempt === 19) break;
	if (attempt === 0) notes.push(`waiting for the edge to serve ${localCommit}`);
	await sleep(15000);
}
if (!health) failures.push('health unreachable');
else {
	notes.push(`health: database=${health.database} build=${health.build?.commit ?? 'unknown'}`);
	if (health.status !== 'UP') failures.push(`health reports ${health.status}`);
}

if (health && !health.build?.commit) {
	// Only a build from before the identity existed answers without one, so this is
	// the stale-worker case rather than a missing feature.
	const line = 'live build reports no commit: the worker predates the build identity and is stale';
	if (allowStale) notes.push(`${line} (allowed)`);
	else failures.push(line);
} else if (health?.build?.commit && localCommit) {
	if (health.build.commit === localCommit) {
		notes.push(`live build matches this checkout (${localCommit})`);
	} else if (allowStale) {
		notes.push(`live build ${health.build.commit} differs from checkout ${localCommit} (allowed)`);
	} else {
		failures.push(
			`live build is ${health.build.commit}, this checkout is ${localCommit}: the worker is stale`
		);
	}
}

// 2. Every immutable file the document names has to exist.
const pages = ['/', '/home', '/search', '/community'];
const seen = new Set();
for (const page of pages) {
	let html;
	try {
		html = await (await get(page)).text();
	} catch (err) {
		failures.push(`${page} unreachable: ${err.message}`);
		continue;
	}
	const refs = new Set(
		[...html.matchAll(/(?:href|src)="(\/_app\/immutable\/[^"]+)"/g)].map((m) => m[1])
	);
	// The link header carries the modulepreload set, which the browser fetches
	// before it parses a single tag.
	const header = await get(page).then((r) => r.headers.get('link') ?? '');
	for (const m of header.matchAll(/<\.?(\/_app\/immutable\/[^>]+)>/g)) refs.add(m[1]);

	const missing = [];
	for (const ref of refs) {
		if (seen.has(ref)) continue;
		seen.add(ref);
		const res = await getAsset(ref);
		if (res.status !== 200) missing.push(`${res.status} ${ref}`);
	}
	// A deploy swaps the asset set before every PoP has the new document, so a
	// chunk can answer 404 for a few seconds. Ask again before calling it a failure.
	let stillMissing = missing;
	for (let attempt = 0; attempt < 3 && stillMissing.length; attempt++) {
		await sleep(8000);
		const again = [];
		for (const entry of stillMissing) {
			const ref = entry.slice(entry.indexOf(' ') + 1);
			const res = await getAsset(ref);
			if (res.status !== 200) again.push(`${res.status} ${ref}`);
		}
		stillMissing = again;
	}
	if (stillMissing.length) {
		failures.push(
			`${page} names ${stillMissing.length} chunk(s) that do not load:\n    ${stillMissing.slice(0, 8).join('\n    ')}`
		);
	}
}

notes.push(`${seen.size} immutable files checked across ${pages.length} pages`);

for (const note of notes) console.log(`  ${note}`);
if (failures.length) {
	console.error('\nFAILED');
	for (const failure of failures) console.error(`  - ${failure}`);
	process.exit(1);
}
console.log('\nOK: the live worker serves this build and every file it names');
