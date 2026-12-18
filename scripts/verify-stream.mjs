#!/usr/bin/env node
/**
 * Exercise a running stream edge end to end: health, manifest, variant,
 * segment, range, revalidation, preflight and a negative case.
 *
 *   node scripts/verify-stream.mjs http://127.0.0.1:8788
 *   node scripts/verify-stream.mjs https://stream.4kun.top --origin https://ch.4kun.top
 *   node scripts/verify-stream.mjs http://127.0.0.1:8788 --secret "$STREAM_SIGNING_SECRET"
 *
 * Exits non-zero on the first failed check.
 */
import { createHmac } from 'node:crypto';

const arg = (name, fallback) => {
	const index = process.argv.indexOf(`--${name}`);
	return index > -1 ? process.argv[index + 1] : fallback;
};

const base = (arg('url', process.argv[2] ?? 'http://127.0.0.1:8788') ?? '').replace(/\/+$/, '');
const origin = arg('origin', 'http://localhost:12000');
const secret = arg('secret', process.env.STREAM_SIGNING_SECRET ?? '');
const masterPath = arg('path', '/hls/placeholder/master.m3u8');

let failures = 0;
const check = (name, condition, detail = '') => {
	if (condition) {
		console.log(`  ok   ${name}`);
	} else {
		failures++;
		console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
	}
};

const sign = (key, expires) =>
	createHmac('sha256', secret).update(`${key}\n${expires}`).digest('base64url');

const signUrl = (path) => {
	if (!secret) return `${base}${path}`;
	const key = `hls${path.replace(/^\/hls/, '')}`;
	const expires = Math.floor(Date.now() / 1000) + 300;
	return `${base}${path}?e=${expires}&s=${sign(key, expires)}`;
};

async function main() {
	console.log(`stream edge: ${base}`);

	const health = await fetch(`${base}/health`);
	const body = await health.json().catch(() => ({}));
	check('health answers 200', health.status === 200, `status ${health.status}`);
	check('bucket is bound', body.bucket === 'bound', JSON.stringify(body));
	if (body.signed && !secret) console.log('  note  edge requires signatures; pass --secret');

	const masterUrl = signUrl(masterPath);
	const master = await fetch(masterUrl, { headers: { Origin: origin } });
	const masterText = await master.text();
	check('master answers 200', master.status === 200, `status ${master.status}`);
	check('master is an HLS playlist', masterText.startsWith('#EXTM3U'), masterText.slice(0, 60));
	check(
		'master content type',
		(master.headers.get('content-type') ?? '').includes('mpegurl'),
		master.headers.get('content-type') ?? ''
	);
	check('CORS allows the app origin', master.headers.get('access-control-allow-origin') !== null);

	const variantLine = masterText
		.split('\n')
		.map((line) => line.trim())
		.find((line) => line && !line.startsWith('#'));
	check('master lists a variant', Boolean(variantLine), variantLine ?? 'none');

	if (variantLine) {
		const variantUrl = new URL(variantLine, masterUrl).toString();
		const variant = await fetch(variantUrl);
		const variantText = await variant.text();
		check('variant answers 200', variant.status === 200, `status ${variant.status}`);
		check('variant lists segments', variantText.includes('#EXTINF'), variantText.slice(0, 60));

		const segmentLine = variantText
			.split('\n')
			.map((line) => line.trim())
			.find((line) => line && !line.startsWith('#'));
		check('variant lists a segment', Boolean(segmentLine), segmentLine ?? 'none');

		if (segmentLine) {
			const segmentUrl = new URL(segmentLine, variantUrl).toString();
			const head = await fetch(segmentUrl, { method: 'HEAD' });
			const size = Number(head.headers.get('content-length') ?? 0);
			check('segment HEAD answers 200', head.status === 200, `status ${head.status}`);
			check('segment advertises ranges', head.headers.get('accept-ranges') === 'bytes');
			check('segment has bytes', size > 0, `${size} B`);

			const ranged = await fetch(segmentUrl, { headers: { Range: 'bytes=0-99' } });
			const bytes = new Uint8Array(await ranged.arrayBuffer());
			check('range answers 206', ranged.status === 206, `status ${ranged.status}`);
			check(
				'range content-range',
				ranged.headers.get('content-range') === `bytes 0-99/${size}`,
				ranged.headers.get('content-range') ?? ''
			);
			check('range returns 100 bytes', bytes.byteLength === 100, `${bytes.byteLength} B`);

			const etag = head.headers.get('etag');
			check('segment has an ETag', Boolean(etag), etag ?? '');
			if (etag) {
				const revalidated = await fetch(segmentUrl, {
					headers: { 'If-None-Match': etag }
				});
				check(
					'If-None-Match answers 304',
					revalidated.status === 304,
					`status ${revalidated.status}`
				);
			}
		}
	}

	const preflight = await fetch(`${base}${masterPath}`, {
		method: 'OPTIONS',
		headers: { Origin: origin, 'Access-Control-Request-Headers': 'range' }
	});
	check('preflight answers 204', preflight.status === 204, `status ${preflight.status}`);
	check(
		'preflight allows the origin',
		preflight.headers.get('access-control-allow-origin') !== null
	);

	const missing = await fetch(signUrl('/hls/definitely-not-published/master.m3u8'));
	check('unknown ladder answers 404', missing.status === 404, `status ${missing.status}`);

	console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
	process.exit(failures ? 1 : 0);
}

main().catch((error) => {
	console.error(error.message);
	process.exit(1);
});
