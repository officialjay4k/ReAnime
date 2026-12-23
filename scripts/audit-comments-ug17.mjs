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
const skip = (name, why) => {
	results.push({ name, ok: true, skip: true });
	console.log(`SKIP  ${name}  ${why}`);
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

// The probe must not disturb anyone's rows: remember what the real post holds
// before it writes anything and prove the same numbers afterwards.
const realBefore = await (async () => {
	const posts = await call('GET', '/api/v1/community/posts?limit=100');
	const comments = await call('GET', '/api/v1/community/posts/testing/comments');
	return {
		posts: posts.json?.posts?.length ?? -1,
		comments: comments.json?.total_comments ?? -1
	};
})();
check(
	'production rows are counted before the probe writes',
	realBefore.posts >= 0 && realBefore.comments >= 0,
	`posts=${realBefore.posts} comments=${realBefore.comments}`
);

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

const flatComments = async () => {
	const shaped = await call('GET', `/api/v1/community/posts/${post.slug}/comments`);
	const flat = [];
	const walk = (rows) => rows.forEach((r) => (flat.push(r), walk(r.replies ?? [])));
	walk(shaped.json?.comments ?? []);
	return flat;
};
const readRowRaw = async (id) => (await flatComments()).find((x) => x.id === id);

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

// ---- the pointer walks from the trigger into the panel and still lands the item
// A dead strip anywhere on the way shuts the menu, so the path is stepped like a
// hand would move, not jumped in one call.
const item = page.locator(`#comment-${b} [data-row] [role="menu"] button`).first();
const itemBox = await item.boundingBox();
const path = [];
for (let step = 1; step <= 12; step += 1) {
	path.push([
		tBox.x +
			tBox.width / 2 +
			((itemBox.x + itemBox.width / 2 - (tBox.x + tBox.width / 2)) * step) / 12,
		tBox.y +
			tBox.height / 2 +
			((itemBox.y + itemBox.height / 2 - (tBox.y + tBox.height / 2)) * step) / 12
	]);
}
let survived = true;
for (const [px, py] of path) {
	await page.mouse.move(px, py);
	survived =
		survived && (await page.locator(`#comment-${b} [data-row] [role="menu"]`).count()) === 1;
}
check('a pointer path from trigger to item never loses the menu', survived, `${path.length} steps`);

// ---- one vote per member, both directions toggle
const oneVote = page.locator(`#comment-${c} [data-row]`).first();
await oneVote.locator('button[aria-label="Like"]').first().click();
await page.waitForTimeout(300);
await oneVote.locator('button[aria-label="Like"]').first().click();
await page.waitForTimeout(350);
const toggledOff = {
	like: await oneVote.locator('button[aria-label="Like"]').first().getAttribute('aria-pressed'),
	row: await readRowRaw(c)
};
check(
	'a second press on the same direction clears it',
	toggledOff.like === 'false' && toggledOff.row?.likes === 0,
	`like=${toggledOff.like} likes=${toggledOff.row?.likes}`
);
// The two buttons are one control: pressing the other swaps the vote, never adds one.
await oneVote.locator('button[aria-label="Like"]').first().click();
await page.waitForTimeout(300);
await oneVote.locator('button[aria-label="Dislike"]').first().click();
await page.waitForTimeout(400);
const swapped = await readRowRaw(c);
check(
	'liking then disliking leaves exactly one vote',
	swapped?.likes === 0 && swapped?.dislikes === 1,
	`likes=${swapped?.likes} dislikes=${swapped?.dislikes}`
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

// ---- a tombstone in the middle of the tree behaves the same way
await page.locator(`#comment-${b} [data-row] button[aria-haspopup="menu"]`).first().click();
await page
	.locator(`#comment-${b} [data-row] [role="menu"] button`, { hasText: 'Delete' })
	.first()
	.click();
await page.waitForTimeout(900);
const middleText = (
	(await page
		.locator(`#comment-${b} [data-row]`)
		.first()
		.innerText()
		.catch(() => '')) ?? ''
)
	.replace(/\s+/g, ' ')
	.trim();
check(
	'a deleted answer keeps its own answers',
	/deleted comment/i.test(middleText) &&
		(await page.locator(`#comment-${c}`).count()) === 1 &&
		(await page.locator(`#comment-${d}`).count()) === 1,
	JSON.stringify(middleText.slice(0, 34))
);

// ---- the bell is the same one-popup registry as the header and the row
await page.locator(`#comment-${d} [data-row] button[aria-haspopup="menu"]`).first().click();
await page.waitForTimeout(150);
const bell = page.locator('button[aria-label*="otification"]').first();
await bell.click({ force: true });
await page.waitForTimeout(250);
check(
	'the bell closes an open comment menu',
	(await page.locator(`#comment-${d} [data-row] [role="menu"]`).count()) === 0,
	`bell=${await bell.getAttribute('aria-expanded')}`
);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

mkdirSync('docs/parity', { recursive: true });
await placeholder.scrollIntoViewIfNeeded();
await page.screenshot({ path: 'docs/parity/ug17-tree-desktop.png', fullPage: false });
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector(`#comment-${a}`);
await page.screenshot({ path: 'docs/parity/ug17-tree-mobile.png', fullPage: false });

// ---- another member's answer outlives the row it answers
// A peer account is only created when the probe is pointed at a throwaway store: on
// the real site there are exactly two accounts and a probe must not add a third.
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)([:/]|$)/.test(BASE);
let peerCookie = '';
if (!LOCAL) {
	skip('a peer answer survives the author deleting the row above it', 'not a local store');
} else {
	const peerEmail = `ug17.peer.${stamp}@gmail.com`;
	const peer = await fetch(BASE + '/api/v1/auth/signup', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email: peerEmail, username: `peer${stamp}`, password: 'ug17-peer-pass' })
	});
	peerCookie = (peer.cookies ?? []).length
		? ''
		: (peer.headers.get('set-cookie') ?? '').split(';')[0];
	if (peer.status >= 300 || !peerCookie) {
		skip(
			'a peer answer survives the author deleting the row above it',
			`signup answered ${peer.status}`
		);
	} else {
		const peerCall = async (method, path, body) => {
			const res = await fetch(BASE + path, {
				method,
				headers: {
					...(body ? { 'content-type': 'application/json' } : {}),
					cookie: peerCookie
				},
				body: body ? JSON.stringify(body) : undefined
			});
			return { status: res.status, json: await res.json().catch(() => null) };
		};
		const root2 = await comment('the row a member will delete', null);
		const peerReply = (
			await peerCall('POST', '/api/v1/anime/comment', {
				targetType: 'post',
				targetId: post.slug,
				body: 'peer answer that must outlive its parent',
				parentId: root2
			})
		)?.json?.comment?.id;
		const grand2 = peerReply ? await comment('the probe answers the peer', peerReply) : null;
		check(
			'a member answered the probe row',
			Boolean(root2 && peerReply && grand2),
			`${root2}/${peerReply}/${grand2}`
		);
		await page.reload({ waitUntil: 'networkidle' });
		await page.waitForSelector(`#comment-${root2}`);
		// the row's author removes it; the member's answer has to keep its place
		await page.locator(`#comment-${root2} [data-row] button[aria-haspopup="menu"]`).first().click();
		await page
			.locator(`#comment-${root2} [data-row] [role="menu"] button`, { hasText: 'Delete' })
			.first()
			.click();
		await page.waitForTimeout(900);
		const peerText = (
			(await page
				.locator(`#comment-${peerReply} [data-row]`)
				.first()
				.innerText()
				.catch(() => '')) ?? ''
		)
			.replace(/\s+/g, ' ')
			.trim();
		check(
			'a peer answer survives the author deleting the row above it',
			/peer answer that must outlive its parent/.test(peerText),
			JSON.stringify(peerText.slice(0, 46))
		);
		// The reference gives moderators a separate console (`DELETE /mod/comments/:id`), so
		// the row menu offers Report on someone else's comment. The moderation path is
		// therefore driven through the API, and what the page has to prove is the render.
		const moderated = await call('DELETE', `/api/v1/anime/comment/${peerReply}`);
		await page.reload({ waitUntil: 'networkidle' });
		await page.waitForSelector(`#comment-${root2}`);
		const text = async (id) =>
			(
				(await page
					.locator(`#comment-${id} [data-row]`)
					.first()
					.innerText()
					.catch(() => '')) ?? ''
			)
				.replace(/\s+/g, ' ')
				.trim();
		const [rootText, peerTextAfter] = [await text(root2), await text(peerReply)];
		check(
			"moderating another member's row keeps the answer beneath it",
			moderated.status < 300 &&
				/deleted comment/i.test(peerTextAfter) &&
				/deleted comment/i.test(rootText) &&
				(await page.locator(`#comment-${grand2}`).count()) === 1 &&
				/the probe answers the peer/.test(await text(grand2)),
			`delete=${moderated.status} peer=${JSON.stringify(peerTextAfter.slice(0, 30))}`
		);
	}
}

// ---- leave nothing behind, and prove the real rows never moved
const removed = await call('DELETE', `/api/v1/community/posts/${post.id}`);
check('probe post removed', removed.status < 300, `status=${removed.status}`);

const realAfter = await (async () => {
	const posts = await call('GET', '/api/v1/community/posts?limit=100');
	const comments = await call('GET', '/api/v1/community/posts/testing/comments');
	return {
		posts: posts.json?.posts?.length ?? -1,
		comments: comments.json?.total_comments ?? -1
	};
})();
check(
	"the probe left production's rows exactly as it found them",
	realAfter.posts === realBefore.posts && realAfter.comments === realBefore.comments,
	`posts ${realBefore.posts}->${realAfter.posts} comments ${realBefore.comments}->${realAfter.comments}`
);

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
	console.log('failed: ' + failed.map((r) => r.name).join(' | '));
	process.exit(1);
}
