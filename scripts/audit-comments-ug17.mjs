/**
 * The comment thread, driven the way a reader drives it (ug000017): a four-deep
 * thread, a deleted parent that has to survive as a placeholder, a vote that has
 * to come back after a reload, and the More menu that has to answer everywhere
 * inside its own rectangle. Also proves the one-popup rule with the header menu.
 *
 *   node scripts/audit-comments-ug17.mjs <baseUrl> <email> <password>
 *
 * The probe post and its comments are removed at the end.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = process.argv[3];
const PASSWORD = process.argv[4];
if (!EMAIL || !PASSWORD) {
	console.error('usage: node scripts/audit-comments-ug17.mjs <baseUrl> <email> <password>');
	process.exit(2);
}

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

const login = await fetch(BASE + '/api/v1/auth/login', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ identifier: EMAIL, password: PASSWORD })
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

const stamp = Date.now().toString(36);
const created = await call('POST', '/api/v1/community/posts', {
	title: `ug17 probe ${stamp}`,
	content: 'thread shape probe',
	category: 'general'
});
const post = created.json?.post;
check(
	'probe post created',
	created.status < 300 && Boolean(post?.slug),
	`slug=${post?.slug ?? 'none'}`
);

const comment = async (body, parentId) => {
	const res = await call('POST', '/api/v1/anime/comment', {
		targetType: 'post',
		targetId: post.slug,
		body,
		...(parentId ? { parentId } : {})
	});
	return res.json?.comment?.id ?? null;
};

const a = await comment('root of the probe thread');
const b = a ? await comment('answer one', a) : null;
const c = b ? await comment('answer two', b) : null;
const d = c ? await comment('answer three', c) : null;
check('four rows strung together', Boolean(a && b && c && d), `${a}/${b}/${c}/${d}`);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([
	{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE }
]);
const page = await ctx.newPage();
await page.goto(`${BASE}/community/${post.slug}`, { waitUntil: 'networkidle' });
await page.waitForSelector(`#comment-${a}`, { timeout: 15000 });

const box = async (id) => page.locator(`#comment-${id}`).boundingBox();
const [bA, bB, bC, bD] = [await box(a), await box(b), await box(c), await box(d)];
check(
	'replies step in from their parent',
	bA && bB && bC && bB.x > bA.x + 4 && bC.x > bB.x + 4,
	`x=${[bA?.x, bB?.x, bC?.x].map((n) => Math.round(n ?? -1)).join(',')}`
);
check(
	'indentation stops after two levels',
	bC && bD && Math.abs(bD.x - bC.x) < 1,
	`depth2=${Math.round(bC?.x ?? -1)} depth3=${Math.round(bD?.x ?? -1)}`
);

// ---- More menu answers inside its whole rectangle
// Rows nest, so the row's own bar is addressed through its marker, not by descendant search.
const trigger = page.locator(`#comment-${b} [data-row] button[aria-haspopup="menu"]`).first();
await trigger.click();
const menu = page.locator(`#comment-${b} [data-row] [role="menu"]`).first();
await menu.waitFor({ state: 'visible', timeout: 5000 });
const mBox = await menu.boundingBox();
const probes = await page.evaluate(
	({ x, y, w, h }) => {
		const points = [
			[x + 3, y + 3],
			[x + w - 3, y + 3],
			[x + 3, y + h - 3],
			[x + w - 3, y + h - 3],
			[x + w / 2, y + h / 2],
			[x + 3, y + h / 2],
			[x + w / 2, y + 3],
			[x + w - 3, y + h / 2],
			[x + w / 2, y + h - 3]
		];
		return points.map(([px, py]) => {
			const el = document.elementFromPoint(px, py);
			return Boolean(el?.closest('[role="menu"]'));
		});
	},
	{ x: mBox.x, y: mBox.y, w: mBox.width, h: mBox.height }
);
check(
	'every point in the More menu is the menu',
	probes.every(Boolean),
	`${probes.filter(Boolean).length}/9`
);

// A dead strip between the trigger and the panel is the classic miss: the pointer
// crosses it, the outside-click shuts the menu, and the item is never reached.
const tBox = await trigger.boundingBox();
const gap = Math.round(mBox.y - (tBox.y + tBox.height));
const aboveHit = await page.evaluate(
	({ px, py }) => Boolean(document.elementFromPoint(px, py)?.closest('[role="menu"], button')),
	{ px: mBox.x + mBox.width / 2, py: mBox.y - 2 }
);
check(
	'panel reaches its trigger',
	gap <= 1 && (gap <= 0 || aboveHit),
	`gap=${gap}px above=${aboveHit}`
);

// ---- one popup at a time
await page.locator('button[aria-label="User Menu"]').click({ force: true });
await page.waitForTimeout(200);
const menuAfterHeader = await page.locator(`#comment-${b} [data-row] [role="menu"]`).count();
const headerOpen = await page
	.locator('button[aria-label="User Menu"]')
	.getAttribute('aria-expanded');
check(
	'header menu closes the comment menu',
	menuAfterHeader === 0 && headerOpen === 'true',
	`comment=${menuAfterHeader} header=${headerOpen}`
);

await trigger.click({ force: true });
await page.waitForTimeout(200);
const headerAfterComment = await page
	.locator('button[aria-label="User Menu"]')
	.getAttribute('aria-expanded');
const menuAfterComment = await page.locator(`#comment-${b} [data-row] [role="menu"]`).count();
check(
	'comment menu closes the header menu',
	menuAfterComment === 1 && headerAfterComment === 'false',
	`comment=${menuAfterComment} header=${headerAfterComment}`
);

// outside click closes the open one
// A quiet patch of the post header, well away from any control.
await page.mouse.click(320, 150);
await page.waitForTimeout(150);
check(
	'outside click closes it',
	(await page.locator(`#comment-${b} [data-row] [role="menu"]`).count()) === 0
);

// ---- a vote survives the reload
const row = page.locator(`#comment-${c} [data-row]`);
await row.locator('button[aria-label="Like"]').first().click();
await page.waitForTimeout(350);
await row.locator('button[aria-label="Dislike"]').first().click();
await page.waitForTimeout(350);
const beforeReload = await row
	.locator('button[aria-label="Dislike"]')
	.first()
	.getAttribute('aria-pressed');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector(`#comment-${c}`);
const afterReload = await page
	.locator(`#comment-${c} [data-row] button[aria-label="Dislike"]`)
	.first()
	.getAttribute('aria-pressed');
const likeAfter = await page
	.locator(`#comment-${c} [data-row] button[aria-label="Like"]`)
	.first()
	.getAttribute('aria-pressed');
check(
	'the vote direction survives a reload',
	beforeReload === 'true' && afterReload === 'true' && likeAfter === 'false',
	`before=${beforeReload} after=${afterReload} like=${likeAfter}`
);

// A member holds at most one vote, and the counters follow it.
const voteRow = page.locator(`#comment-${c} [data-row]`).first();
const readRow = async () => {
	const shaped = await call('GET', `/api/v1/community/posts/${post.slug}/comments`);
	const flat = [];
	const walk = (rows) => rows.forEach((r) => (flat.push(r), walk(r.replies ?? [])));
	walk(shaped.json?.comments ?? []);
	return flat.find((x) => x.id === c);
};
await voteRow.locator('button[aria-label="Dislike"]').first().click();
await page.waitForTimeout(400);
const cleared = {
	like: await voteRow.locator('button[aria-label="Like"]').first().getAttribute('aria-pressed'),
	dislike: await voteRow
		.locator('button[aria-label="Dislike"]')
		.first()
		.getAttribute('aria-pressed'),
	row: await readRow()
};
check(
	'a second press takes the vote back',
	cleared.like === 'false' &&
		cleared.dislike === 'false' &&
		cleared.row?.likes === 0 &&
		cleared.row?.dislikes === 0 &&
		cleared.row?.user_like === false,
	`dirs=${cleared.like}/${cleared.dislike} likes=${cleared.row?.likes} dislikes=${cleared.row?.dislikes}`
);

// Both call shapes have to move the same row, and the read has to name the member's vote.
const legacyUp = await call('POST', '/api/v1/anime/comment/like', { id: c, like: true });
const afterLegacy = await readRow();
const newerDown = await call('POST', `/api/v1/community/comments/${c}/vote`, { direction: -1 });
const afterNewer = await readRow();
check(
	'both vote shapes move the same row',
	legacyUp.status < 300 &&
		afterLegacy?.likes === 1 &&
		afterLegacy?.user_like === true &&
		afterLegacy?.isLiked === true &&
		newerDown.status < 300 &&
		afterNewer?.likes === 0 &&
		afterNewer?.dislikes === 1 &&
		afterNewer?.isUnliked === true,
	`legacy=${legacyUp.status}/${afterLegacy?.likes}/${afterLegacy?.user_like} newer=${newerDown.status}/${afterNewer?.dislikes}/${afterNewer?.isUnliked}`
);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector(`#comment-${c}`);
const downAfterShapes = await page
	.locator(`#comment-${c} [data-row] button[aria-label="Dislike"]`)
	.first()
	.getAttribute('aria-pressed');
check(
	'the page draws the vote the API reports',
	downAfterShapes === 'true',
	`dislike=${downAfterShapes}`
);

// ---- deleting a parent leaves the answers standing
await page.locator(`#comment-${a} [data-row] button[aria-haspopup="menu"]`).first().click();
await page
	.locator(`#comment-${a} [data-row] [role="menu"] button`, { hasText: 'Delete' })
	.first()
	.click();
await page.waitForTimeout(900);
const placeholder = page.locator(`#comment-${a} [data-row]`).first();
const placeholderText = (await placeholder.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
const childStill = await page.locator(`#comment-${b}`).count();
const grandchildren = await page.locator(`#comment-${c}`).count();
check(
	'the deleted row stays as a placeholder',
	/deleted comment/i.test(placeholderText) && !/parent row|root of the probe/.test(placeholderText),
	JSON.stringify(placeholderText.slice(0, 40))
);
check(
	'its answers are still there',
	childStill === 1 && grandchildren === 1,
	`child=${childStill} grandchild=${grandchildren}`
);
const placeholderVotes = await placeholder.locator('button[aria-label="Like"]').count();
check('a placeholder offers no vote', placeholderVotes === 0);

mkdirSync('docs/parity', { recursive: true });
await placeholder.scrollIntoViewIfNeeded();
await page.screenshot({ path: 'docs/parity/ug17-tree-desktop.png', fullPage: false });
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector(`#comment-${a}`);
await page.screenshot({ path: 'docs/parity/ug17-tree-mobile.png', fullPage: false });

// ---- leave nothing behind
const removed = await call('DELETE', `/api/v1/community/posts/${post.id}`);
check('probe post removed', removed.status < 300, `status=${removed.status}`);

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
	console.log('failed: ' + failed.map((r) => r.name).join(' | '));
	process.exit(1);
}
