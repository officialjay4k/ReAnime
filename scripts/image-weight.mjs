import { chromium } from 'playwright';

/**
 * Reports every image on a route with its natural size, its rendered size and the
 * bytes the browser actually fetched, so an oversized cover is a number and not a
 * guess. `node scripts/image-weight.mjs /watch/naruto-bjfend`.
 */

const base = process.env.BASE_URL ?? 'http://127.0.0.1:12011';
const routes = process.argv.slice(2);

if (!routes.length) {
	console.error('usage: node scripts/image-weight.mjs /path [/path...]');
	process.exit(2);
}

const browser = await chromium.launch();

for (const route of routes) {
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	const bytes = new Map();
	page.on('response', async (response) => {
		const type = response.request().resourceType();
		if (type !== 'image') return;
		try {
			const length = (await response.body()).length;
			bytes.set(response.url(), length);
		} catch {
			/* a redirected or aborted image has no body to weigh */
		}
	});
	await page.goto(base + route, { waitUntil: 'networkidle' });

	const images = await page.evaluate(() =>
		[...document.images].map((img) => ({
			src: img.currentSrc || img.src,
			natural: `${img.naturalWidth}x${img.naturalHeight}`,
			rendered: `${Math.round(img.getBoundingClientRect().width)}x${Math.round(img.getBoundingClientRect().height)}`,
			loading: img.loading || '(eager)',
			sizes: img.sizes || '',
			srcset: Boolean(img.srcset)
		}))
	);

	let total = 0;
	console.log(`\n${route} — ${images.length} images`);
	for (const img of images) {
		const size = bytes.get(img.src) ?? 0;
		total += size;
		const over = img.srcset ? '' : ' no-srcset';
		console.log(
			`  ${String(size).padStart(8)} B  ${img.natural.padEnd(11)} -> ${img.rendered.padEnd(11)} ${img.loading.padEnd(8)}${over}  ${img.src.split('/').slice(-1)[0]}`
		);
	}
	console.log(`  TOTAL ${total} B (${(total / 1024).toFixed(0)} KiB)`);
	await page.close();
}

await browser.close();
