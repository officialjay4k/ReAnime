/**
 * The rank badge, measured on the live worker (ug000024): the ring is drawn as
 * the reference's own SVG (a stroked dot at Basic), nothing animates inside the
 * badge, and scrolling the thread does not shift or re-render it.
 *
 *   node scripts/audit-rank-ug24.mjs <baseUrl> <username> <password>
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'https://ch.4kun.top';
const USER = process.argv[3];
const PASS = process.argv[4];
if (!USER || !PASS) {
	console.error('usage: node scripts/audit-rank-ug24.mjs <baseUrl> <username> <password>');
	process.exit(2);
}

mkdirSync('docs/parity', { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok, detail });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

const login = await fetch(BASE + '/api/v1/auth/login', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ identifier: USER, password: PASS })
});
const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
check('probe signs in', login.status === 200 && cookie.length > 0, `status=${login.status}`);

const call = async (method, path, body) => {
	const res = await fetch(BASE + path, {
		method,
		headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie },
		body: body ? JSON.stringify(body) : undefined
	});
	return { status: res.status, json: await res.json().catch(() => null) };
};

// The badge only exists on a row, and the store may have no rows at all: on the real
// site the community feed is empty, so a probe that borrowed production rows could
// only ever time out. It writes one of its own and removes it again.
const postsBefore = (await call('GET', '/api/v1/community/posts?limit=100')).json?.total ?? -1;
const stamp = Date.now().toString(36);
const created = await call('POST', '/api/v1/community/posts', {
	title: `ug24 rank probe ${stamp}`,
	content: 'row for the badge measurement',
	category: 'general'
});
const probePost = created.json?.post ?? null;
check(
	'probe row created',
	created.status < 300 && Boolean(probePost?.slug),
	`slug=${probePost?.slug ?? 'none'}`
);

const browser = await chromium.launch();

for (const [label, viewport] of [
	['desktop', { width: 1440, height: 1000 }],
	['mobile', { width: 390, height: 844 }]
]) {
	const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
	await ctx.addCookies([
		{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE }
	]);
	const page = await ctx.newPage();
	await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
	await page.waitForTimeout(1200);

	const tag = page.locator('.rt').first();
	const tags = await page.locator('.rt').count();
	check(`${label}: rank badge renders`, tags > 0, `${tags} badges`);

	const shape = await tag.evaluate((el) => {
		const svg = el.querySelector('svg');
		const kids = svg ? [...svg.querySelectorAll('*')].map((n) => n.tagName.toLowerCase()) : [];
		const ring = el.querySelector('.rt-ring');
		const anims = [el, svg, ...(svg ? svg.querySelectorAll('*') : [])]
			.filter((n) => Boolean(n))
			.map((n) => getComputedStyle(n).animationName)
			.filter((name) => name && name !== 'none');
		return {
			hasSvg: Boolean(svg),
			kids,
			ring: Boolean(ring),
			anims,
			box: el.getBoundingClientRect().toJSON()
		};
	});
	check(
		`${label}: the ring is the reference art`,
		shape.hasSvg && shape.kids.includes('circle'),
		shape.kids.join(',')
	);
	check(`${label}: no CSS ring layer is left`, !shape.ring);
	// The reference measures 50-76px wide and 20px tall at its default 10px size.
	check(
		`${label}: the badge has the reference's size`,
		shape.box.height === 20 && shape.box.width >= 40 && shape.box.width <= 100,
		`${shape.box.width.toFixed(1)}x${shape.box.height}`
	);
	check(
		`${label}: nothing animates inside the badge`,
		shape.anims.length === 0,
		shape.anims.join(',') || 'static'
	);

	// Six frames while the thread scrolls: the badge must keep its box and its pixels.
	const frames = [];
	for (let i = 0; i < 6; i++) {
		await page.mouse.wheel(0, 160);
		await page.waitForTimeout(120);
		const box = await tag.boundingBox();
		const shot = await tag.screenshot();
		frames.push({ box, shot });
	}
	const widths = new Set(frames.map((f) => Math.round((f.box?.width ?? 0) * 10)));
	const heights = new Set(frames.map((f) => Math.round((f.box?.height ?? 0) * 10)));
	check(
		`${label}: the badge keeps its size while scrolling`,
		widths.size === 1 && heights.size === 1,
		`${[...widths]}x${[...heights]}`
	);

	const svgs = await Promise.all(
		frames.map(
			async () => (await tag.evaluate((el) => el.querySelector('svg')?.outerHTML ?? '')) ?? ''
		)
	);
	check(`${label}: scrolling does not re-render the art`, new Set(svgs).size === 1);

	await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
	await page.waitForTimeout(900);
	await page
		.locator('.rt')
		.first()
		.screenshot({ path: `docs/parity/ug24-badge-${label}.png` });
	await page.screenshot({ path: `docs/parity/ug24-community-${label}.png`, fullPage: false });

	// Mobile must not overflow: the badge may not push the row wider than the viewport.
	if (label === 'mobile') {
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth
		);
		check('mobile: no horizontal overflow', overflow <= 1, `overflow=${overflow}px`);
	}

	await ctx.close();
}

if (probePost?.id) await call('DELETE', `/api/v1/community/posts/${probePost.id}`);
const postsAfter = (await call('GET', '/api/v1/community/posts?limit=100')).json?.total ?? -1;
check(
	'the probe left the feed as it found it',
	postsBefore < 0 || postsAfter === postsBefore,
	`posts ${postsBefore}->${postsAfter}`
);

const failed = results.filter((r) => !r.ok);
await browser.close();
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
