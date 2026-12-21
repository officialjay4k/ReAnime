#!/usr/bin/env node
/**
 * Warms the pinned resolve table.
 *
 * A cold title costs its providers' first scrape — five seconds, sometimes twelve —
 * and that cost lands on whoever asks first. This walks the catalog and asks on their
 * behalf, so the row is already there when a viewer arrives. Any `fast=1` resolve
 * writes its own pin, so the sweep needs no privileged endpoint.
 *
 * The catalog is enumerated through search, one seed character at a time, because the
 * listing route answers from a fixed trending set and ignores paging.
 *
 *   node scripts/warm-streams.mjs [--langs sub,dub] [--eps 1] [--limit 600] [--concurrency 8]
 */
const BASE = process.env.WARM_BASE || 'https://ch.4kun.top';
const args = process.argv.slice(2);
const opt = (name, fallback) => {
	const at = args.indexOf(`--${name}`);
	return at === -1 ? fallback : args[at + 1];
};

const langs = opt('langs', 'sub,dub').split(',');
const eps = opt('eps', '1').split(',').map(Number);
const limit = Number(opt('limit', '600'));
const concurrency = Number(opt('concurrency', '8'));

const catalog = async () => {
	const ids = new Set();
	const seeds = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');
	for (const seed of seeds) {
		for (let offset = 0; offset < 1200; offset += 50) {
			const res = await fetch(`${BASE}/api/v1/search?q=${seed}&limit=50&offset=${offset}`);
			if (!res.ok) break;
			const body = await res.json();
			const rows = body.results || [];
			for (const row of rows) if (row.anime_id) ids.add(row.anime_id);
			if (rows.length < 50 || ids.size >= limit) break;
		}
		if (ids.size >= limit) break;
	}
	return [...ids].slice(0, limit);
};

const warm = async (slug, ep, lang) => {
	const url = `${BASE}/api/v1/stream/resolve?anime=${encodeURIComponent(slug)}&ep=${ep}&lang=${lang}&fast=1`;
	const started = Date.now();
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(40000) });
		const body = await res.json();
		return { servers: (body.servers || []).length, ms: Date.now() - started };
	} catch (error) {
		return { servers: 0, error: String(error).slice(0, 60), ms: Date.now() - started };
	}
};

const slugs = await catalog();
const jobs = [];
for (const slug of slugs) for (const ep of eps) for (const lang of langs) jobs.push([slug, ep, lang]);
console.log(`warming ${jobs.length} resolves across ${slugs.length} titles`);

let done = 0;
let pinned = 0;
let empty = 0;
const started = Date.now();
const worker = async () => {
	while (jobs.length) {
		const [slug, ep, lang] = jobs.shift();
		const result = await warm(slug, ep, lang);
		done += 1;
		if (result.servers) pinned += 1;
		else empty += 1;
		if (done % 25 === 0)
			console.log(
				`${done}/${done + jobs.length} ok=${pinned} empty=${empty} ${Math.round((Date.now() - started) / 1000)}s`
			);
	}
};
await Promise.all(Array.from({ length: concurrency }, worker));
console.log(
	`done: ${pinned} pinned, ${empty} without a source, ${Math.round((Date.now() - started) / 1000)}s`
);
