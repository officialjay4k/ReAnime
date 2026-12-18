#!/usr/bin/env node
/**
 * Seed the local `wrangler dev` R2 bucket with a ladder from disk.
 *
 * `wrangler dev` keeps R2 in `.wrangler/state`, which is git-ignored, so a
 * fresh clone starts with an empty bucket and every signed URL 404s. This
 * uploads `static/streams/placeholder` (or `--dir`) under `--prefix`.
 *
 *   node scripts/seed-local-r2.mjs [--dir static/streams/placeholder] [--prefix hls/placeholder]
 */
import { execFileSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const index = args.indexOf(`--${name}`);
	return index === -1 ? fallback : args[index + 1];
};

const dir = flag('dir', 'static/streams/placeholder');
const prefix = flag('prefix', 'hls/placeholder').replace(/^\/+|\/+$/g, '');
const bucket = flag('bucket', 'reanime-streams');
// wrangler persists `--local` state relative to its cwd, and the worker is
// started from `workers/stream`; run from there so both see the same bucket.
const workerDir = resolve('workers/stream');

const TYPES = {
	m3u8: ['application/vnd.apple.mpegurl', 'public, max-age=30, stale-while-revalidate=30'],
	ts: ['video/mp2t', 'public, max-age=31536000, immutable'],
	m4s: ['video/iso.segment', 'public, max-age=31536000, immutable'],
	mp4: ['video/mp4', 'public, max-age=31536000, immutable'],
	m4a: ['audio/mp4', 'public, max-age=31536000, immutable'],
	vtt: ['text/vtt', 'public, max-age=3600'],
	jpg: ['image/jpeg', 'public, max-age=86400'],
	png: ['image/png', 'public, max-age=86400'],
	webp: ['image/webp', 'public, max-age=86400'],
	json: ['application/json', 'public, max-age=60']
};

async function walk(root) {
	const out = [];
	for (const entry of await readdir(root, { withFileTypes: true })) {
		const path = join(root, entry.name);
		if (entry.isDirectory()) out.push(...(await walk(path)));
		else if (entry.isFile()) out.push(path);
	}
	return out;
}

await stat(dir);
const files = (await walk(dir)).sort();
let failed = 0;

for (const file of files) {
	const key = relative(dir, file).split('\\').join('/');
	const extension = key.split('.').pop()?.toLowerCase() ?? '';
	const [contentType, cacheControl] = TYPES[extension] ?? [
		'application/octet-stream',
		'public, max-age=86400'
	];
	try {
		execFileSync(
			'npx',
			[
				'wrangler',
				'r2',
				'object',
				'put',
				`${bucket}/${prefix}/${key}`,
				'--file',
				resolve(file),
				'--local',
				'--content-type',
				contentType,
				'--cache-control',
				cacheControl
			],
			{ cwd: workerDir, stdio: 'ignore' }
		);
		process.stdout.write('.');
	} catch {
		failed += 1;
		process.stdout.write('x');
	}
}

console.log(`\n${files.length - failed}/${files.length} object(s) → r2://${bucket}/${prefix}/`);
if (failed) process.exitCode = 1;
