#!/usr/bin/env node
/**
 * Prove that a watch route actually plays through the stream edge.
 *
 *   node scripts/verify-playback.mjs http://localhost:12000 \
 *     --route /watch/attack-on-titan-p9y2p9 --edge http://127.0.0.1:8788
 *
 * Loads the page in Chromium, records every request to the edge, waits for the
 * video element to have duration, presses play, switches quality and episode,
 * and checks that the playhead moves and that segments really arrived. Exits
 * non-zero on failure.
 */
import { chromium } from 'playwright';

const arg = (name, fallback) => {
	const index = process.argv.indexOf(`--${name}`);
	return index > -1 ? process.argv[index + 1] : fallback;
};

const base = (arg('url', process.argv[2] ?? 'http://localhost:12000') ?? '').replace(/\/+$/, '');
const route = arg('route', '/watch/attack-on-titan-p9y2p9');
const edge = (arg('edge', 'http://127.0.0.1:8788') ?? '').replace(/\/+$/, '');
const edgeHost = new URL(edge).host;
const timeout = Number(arg('timeout', 45_000));
const episode = arg('episode', '2');

let failures = 0;
const check = (name, condition, detail = '') => {
	if (condition) console.log(`  ok   ${name}`);
	else {
		failures++;
		console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
	}
};

const browser = await chromium.launch({
	args: ['--autoplay-policy=no-user-gesture-required']
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const edgeRequests = [];
const errors = [];
page.on('response', (response) => {
	const url = new URL(response.url());
	if (url.host !== edgeHost) return;
	if (!/\.(m3u8|ts|m4s|mp4)$/.test(url.pathname)) return;
	edgeRequests.push({
		path: url.pathname,
		status: response.status(),
		type: response.headers()['content-type'] ?? '',
		bytes: Number(response.headers()['content-length'] ?? 0)
	});
});
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
	if (message.type() === 'error') errors.push(message.text());
});

const benign = (message) =>
	/favicon|Failed to load resource: the server responded with a status of (401|404)/i.test(message);

const playhead = () =>
	page
		.locator('video')
		.first()
		.evaluate((element) => ({
			currentTime: element.currentTime,
			duration: element.duration,
			readyState: element.readyState,
			buffered: element.buffered.length ? element.buffered.end(element.buffered.length - 1) : 0
		}));

const waitForDuration = () =>
	page.waitForFunction(
		() => {
			const element = document.querySelector('video');
			return Boolean(element && Number.isFinite(element.duration) && element.duration > 0);
		},
		null,
		{ timeout }
	);

const startPlaying = () =>
	page
		.locator('video')
		.first()
		.evaluate((element) => {
			element.muted = true;
			return element.play().catch(() => undefined);
		});

try {
	console.log(`playback: ${base}${route} → ${edge}`);
	const response = await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout });
	check('route answers 200', response?.status() === 200, `status ${response?.status()}`);

	const video = page.locator('video').first();
	await video.waitFor({ state: 'attached', timeout });
	await waitForDuration();
	const first = await playhead();
	check('player reports a duration', first.duration > 0, `${first.duration}s`);

	await startPlaying();
	await page.waitForTimeout(4000);
	const playing = await playhead();
	check('playhead advances', playing.currentTime > 0.4, `${playing.currentTime.toFixed(2)}s`);
	check('enough data to play', playing.readyState >= 2, `readyState ${playing.readyState}`);
	check('buffer filled', playing.buffered > 0, `${playing.buffered.toFixed(2)}s buffered`);

	const masterRequests = () => edgeRequests.filter((request) => request.path.endsWith('.m3u8'));
	const segmentRequests = () =>
		edgeRequests.filter((request) => /\.(ts|m4s|mp4)$/.test(request.path));
	check('edge served playlists', masterRequests().length > 0, `${masterRequests().length}`);
	check(
		'edge served media segments',
		segmentRequests().some(
			(request) => (request.status === 200 || request.status === 206) && request.bytes > 0
		),
		`${segmentRequests().length} segment(s)`
	);

	// Quality menu: hls.js reports one entry per master rendition. The controls
	// sit under the page header and the hover overlay, so dispatch the click the
	// way the component's handler receives it rather than fighting hit-testing.
	await page.evaluate(() => document.querySelector('button[aria-label="Quality"]')?.click());
	await page.waitForTimeout(300);
	const qualityCount = await page.evaluate(
		() => document.querySelectorAll('button[aria-label="Quality"] ~ div button').length
	);
	check('quality menu lists the ladder', qualityCount >= 3, `${qualityCount} option(s)`);
	if (qualityCount >= 3) {
		const before = segmentRequests().length;
		await page.evaluate(() => {
			document.querySelectorAll('button[aria-label="Quality"] ~ div button')[2]?.click();
		});
		await page.waitForTimeout(3000);
		const after = await playhead();
		check(
			'playback survives a quality switch',
			after.currentTime > playing.currentTime,
			`${after.currentTime.toFixed(2)}s`
		);
		check('quality switch fetched more media', segmentRequests().length > before);
	}

	// Episode switch: the grid links to ?ep=N and the player has to reload.
	const episodeLink = page.locator(`a[data-episode="${episode}"]`).first();
	if (await episodeLink.count()) {
		const before = segmentRequests().length;
		await page.evaluate((number) => {
			document.querySelector(`a[data-episode="${number}"]`)?.click();
		}, episode);
		await page.waitForURL(new RegExp(`[?&]ep=${episode}(&|$)`), { timeout });
		await waitForDuration();
		await startPlaying();
		await page.waitForTimeout(4000);
		const next = await playhead();
		const active = await page.evaluate(
			(number) =>
				document
					.querySelector(`a[data-episode="${number}"]`)
					?.classList.contains('episode-playing') ?? false,
			episode
		);
		check('episode switch marks the new episode', active);
		check(
			'playback continues after episode switch',
			next.currentTime > 0.4,
			`${next.currentTime.toFixed(2)}s`
		);
		console.log(`  info episode switch: ${segmentRequests().length - before} new segment(s)`);
	} else {
		console.log(`  note  no episode ${episode} link on this title`);
	}

	check(
		'no failed edge responses',
		edgeRequests.every((request) => request.status < 400),
		edgeRequests
			.filter((request) => request.status >= 400)
			.map((request) => `${request.path} ${request.status}`)
			.join(', ')
	);
	const real = errors.filter((message) => !benign(message));
	check('no page errors', real.length === 0, real.slice(0, 2).join(' | '));

	const bytes = segmentRequests().reduce((sum, item) => sum + item.bytes, 0);
	console.log(
		`  info ${edgeRequests.length} edge request(s): ${masterRequests().length} playlist, ` +
			`${segmentRequests().length} segment, ${(bytes / 1e6).toFixed(2)} MB`
	);
} finally {
	await browser.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
