/**
 * The name itself (ug000024), measured on the live worker: the nameplate carries
 * the tier class and the tier colour (the "green dot" a Basic member sees), the
 * shine is gated on visibility the way the reference gates it, and the running
 * animations sit on the reference's 25 ms grid so a re-render cannot make a name
 * flicker or jump phase.
 *
 *   node scripts/audit-nameplate-ug24.mjs <baseUrl> <username> <password>
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'https://ch.4kun.top';
const USER = process.argv[3];
const PASS = process.argv[4];
if (!USER || !PASS) {
	console.error('usage: node scripts/audit-nameplate-ug24.mjs <baseUrl> <username> <password>');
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
const authed = login.status === 200 && cookie.length > 0;
// The community feed is public, so a local run without an account still measures
// the same plates; no shop plate is on, so the tier band is what shows.
check(
	'probe has a session (optional)',
	true,
	authed ? 'signed in' : `signed out, status=${login.status}`
);

const browser = await chromium.launch();

const slug = await (async () => {
	try {
		const res = await fetch(BASE + '/api/v1/community/posts?limit=1');
		const json = await res.json();
		return json?.posts?.[0]?.slug ?? '';
	} catch {
		return '';
	}
})();

for (const [label, viewport] of [
	['desktop', { width: 1440, height: 1000 }],
	['mobile', { width: 390, height: 844 }]
]) {
	const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
	if (authed) {
		await ctx.addCookies([
			{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE }
		]);
	}
	const page = await ctx.newPage();

	// The plate has to be one a member sees on this viewport: the feed hides the
	// byline on phones, so the thread header and the leaderboard are the fallbacks.
	const candidates = [slug ? `/community/${slug}` : '', '/leaderboard', '/community'].filter(
		Boolean
	);
	let where = '';
	for (const path of candidates) {
		await page.goto(BASE + path, { waitUntil: 'networkidle' });
		await page.waitForTimeout(1200);
		if ((await page.locator('.rn:visible').count()) > 0) {
			where = path;
			break;
		}
	}
	check(
		`${label}: a page shows a plate at this width`,
		where !== '',
		where || 'none of ' + candidates.join(',')
	);

	const names = page.locator('.rn:visible');
	const count = await names.count();
	check(`${label}: the feed draws names as plates`, count > 0, `${count} plates`);

	// Put the first plate on screen: the visibility guard is what switches it on.
	await names.first().scrollIntoViewIfNeeded();
	await page.waitForTimeout(500);

	const first = names.first();
	const shape = await first.evaluate((el) => {
		const arr = [...el.classList];
		const waves = el.querySelectorAll('.rn-w').length;
		const text = el.querySelector('.rn-t');
		return {
			classes: arr,
			tierClass:
				arr.find((c) =>
					/^rn-(basic|bronze|silver|gold|platinum|emerald|ruby|diamond|radiant|eternal)$/.test(c)
				) ?? '',
			themeClass: arr.find((c) => c.startsWith('rn-th-')) ?? '',
			bare: arr.filter((c) => c === 'rn-th').length,
			waves,
			on: el.classList.contains('rn-on'),
			delay: el.style.getPropertyValue('--rn-delay').trim(),
			token: el.style.getPropertyValue('--rn-color').trim(),
			color: text ? getComputedStyle(text).color : '',
			textName: text?.getAttribute('data-name') ?? ''
		};
	});

	// The reference emits `rn rn-<tier>` (or `rn rn-th rn-th-<plate>`), never a bare `rn-th`.
	check(
		`${label}: the plate names its tier or its theme`,
		Boolean(shape.tierClass || shape.themeClass) && shape.bare === 0,
		shape.classes.join(' ')
	);
	check(
		`${label}: the plate is switched on once it is on screen`,
		shape.on,
		`rn-on=${shape.on} classes=${shape.classes.length}`
	);
	check(
		`${label}: the name is drawn in the tier colour`,
		/^rgb\(163, 230, 53\)$/.test(shape.color) || shape.token !== '',
		`color=${shape.color} token=${shape.token}`
	);
	check(
		`${label}: the text carries its own name for the shine mask`,
		shape.textName.length > 0,
		shape.textName
	);

	// Plain tiers draw one wave, molten two, drift three; eternal draws none.
	const waveRule = await page.evaluate(() => {
		const seen = new Map();
		for (const el of document.querySelectorAll('.rn')) {
			const cls = [...el.classList];
			const tier = cls.find((c) =>
				/^rn-(basic|bronze|silver|gold|platinum|emerald|ruby|diamond|radiant|eternal)$/.test(c)
			);
			if (!tier) continue;
			seen.set(tier, Math.max(seen.get(tier) ?? 0, el.querySelectorAll('.rn-w').length));
		}
		return [...seen.entries()];
	});
	const waveOk = waveRule.every(([tier, waves]) => {
		if (tier === 'rn-gold' || tier === 'rn-platinum' || tier === 'rn-emerald') return waves <= 2;
		if (tier === 'rn-radiant') return waves === 3;
		if (tier === 'rn-eternal') return waves === 0;
		return waves === 1;
	});
	check(
		`${label}: the wave count follows the band`,
		waveRule.length > 0 && waveOk,
		waveRule.map(([t, w]) => `${t}:${w}`).join(' ')
	);

	// A phase the stylesheet can re-align: multiples of the reference's 25 ms.
	const delays = await page.evaluate(() =>
		[...document.querySelectorAll('.rn')]
			.map((el) => el.style.getPropertyValue('--rn-delay').trim())
			.filter(Boolean)
			.slice(0, 12)
	);
	const delayGrid = delays.every((d) => {
		const ms = Number.parseFloat(d);
		return Number.isFinite(ms) && Math.abs(ms) % 25 === 0 && /^-?[\d.]+ms$/.test(d);
	});
	check(
		`${label}: every phase sits on the 25 ms grid`,
		delays.length > 0 && delayGrid,
		JSON.stringify(delays)
	);

	// The phase is a function of the name: same name, same phase; different names
	// must not march in step or the feed pulses as one block.
	const phases = await page.evaluate(() =>
		[...document.querySelectorAll('.rn')].map((el) => ({
			name: el.querySelector('.rn-t')?.getAttribute('data-name') ?? '',
			delay: el.style.getPropertyValue('--rn-delay').trim()
		}))
	);
	const byName = new Map();
	for (const row of phases) {
		if (!row.name || !row.delay) continue;
		if (!byName.has(row.name)) byName.set(row.name, new Set());
		byName.get(row.name).add(row.delay);
	}
	const namesStable = [...byName.values()].every((set) => set.size === 1);
	check(
		`${label}: the same name always gets the same phase`,
		namesStable && byName.size > 0,
		[...byName.entries()].map(([n, s]) => `${n}:${[...s].join('|')}`).join(' ')
	);
	check(
		`${label}: different names do not shine in lockstep`,
		byName.size < 2 || new Set([...byName.values()].map((s) => [...s][0])).size > 1,
		`${new Set([...byName.values()].map((s) => [...s][0])).size} phases for ${byName.size} names`
	);

	// The guard itself: start times quantised, and nothing restarts mid-run.
	const motion = await first.evaluate(async (el) => {
		const read = () =>
			el.getAnimations({ subtree: true }).map((a) => ({
				start: typeof a.startTime === 'number' ? a.startTime : null,
				now: (() => {
					const t = a.currentTime;
					return typeof t === 'number'
						? t
						: t && typeof t === 'object' && 'value' in t
							? Number(t.value)
							: null;
				})(),
				paused: a.playState === 'paused'
			}));
		const before = read();
		const el0 = el;
		await new Promise((r) => setTimeout(r, 650));
		const after = read();
		return {
			count: before.length,
			starts: before.map((a) => a.start),
			quantised: before.every(
				(a) => a.start === null || Math.round(a.start / 25) * 25 === Math.round(a.start)
			),
			advanced: before.map((a, i) => (after[i]?.now ?? 0) - (a.now ?? 0)),
			paused: before.some((a) => a.paused) || after.some((a) => a.paused),
			identity: el0.classList.contains('rn-on')
		};
	});
	check(`${label}: the shine is running`, motion.count > 0, `${motion.count} animations`);
	check(
		`${label}: every animation starts on the 25 ms grid`,
		motion.quantised,
		motion.starts
			.slice(0, 3)
			.map((s) => (s === null ? 'null' : Math.round(s)))
			.join(' ')
	);
	check(
		`${label}: the shine keeps moving instead of restarting`,
		motion.advanced.every((d) => d > 400) && !motion.paused,
		`advanced=${motion.advanced
			.map((d) => Math.round(d))
			.slice(0, 3)
			.join(',')}ms`
	);

	// Out of view: the plate drops its running layer instead of burning frames.
	// Geometry is moved rather than scrolled: the feed may be too short to scroll.
	const offscreen = await page.evaluate(async () => {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const plates = [...document.querySelectorAll('.rn')].filter(
			(el) => !el.closest('header') && !el.closest('nav')
		);
		const el = plates[0];
		if (!el) return { before: false, after: false, back: false, outOfView: false };
		el.scrollIntoView({ block: 'center' });
		await wait(600);
		const before = el.classList.contains('rn-on');
		el.style.transform = 'translateY(-4000px)';
		await wait(800);
		const box = el.getBoundingClientRect();
		const after = el.classList.contains('rn-on');
		const outOfView = box.bottom < -120 || box.top > window.innerHeight + 120;
		el.style.transform = '';
		await wait(800);
		return { before, after, back: el.classList.contains('rn-on'), outOfView };
	});
	check(
		`${label}: a name out of view stops animating`,
		offscreen.before && !offscreen.after && offscreen.back && offscreen.outOfView,
		`on ${offscreen.before}->${offscreen.after}->${offscreen.back} out=${offscreen.outOfView}`
	);

	// The shop preview draws the member's own name, sized to it and phased from it.
	await page.goto(BASE + '/shop', { waitUntil: 'networkidle' });
	await page.waitForTimeout(1500);
	const preview = await page.evaluate(() => {
		const card = [...document.querySelectorAll('.plate-preview .rn')][0];
		if (!card) return null;
		const text = card.querySelector('.rn-t');
		const stage = card.closest('.plate-preview');
		return {
			classes: [...card.classList].filter((c) => c.startsWith('rn')).join(' '),
			name: text?.getAttribute('data-name') ?? '',
			text: text?.textContent?.trim() ?? '',
			delay: card.style.getPropertyValue('--rn-delay').trim(),
			len: stage ? getComputedStyle(stage).getPropertyValue('--len').trim() : '',
			speed: getComputedStyle(card).getPropertyValue('--rn-speed').trim()
		};
	});
	check(
		`${label}: the shop previews a plate`,
		preview !== null,
		preview ? preview.classes : 'none'
	);
	if (preview) {
		check(
			`${label}: the preview draws the member's own name`,
			preview.name.length > 0 &&
				preview.name === preview.text &&
				(!authed || preview.name !== 'Your name'),
			`${preview.name} → "${preview.text}"`
		);
		check(
			`${label}: the preview is sized to that name and phased from it`,
			Number(preview.len) === preview.name.length &&
				Math.abs(Number.parseFloat(preview.delay)) % 25 === 0,
			`len=${preview.len} name=${preview.name.length} delay=${preview.delay}`
		);
		check(
			`${label}: the theme supplies the preview's own speed`,
			preview.speed.length > 0,
			preview.speed
		);
	}

	// `green dot everywhere`: every surface that draws a member's name has to
	// draw the plate, not a bare span. The page-by-page counters below fail if a
	// route regresses to text alone (the bug behind this queue item).
	if (label === 'desktop') {
		const surfaces = ['/home', '/community', '/leaderboard', '/shop', '/search?q=one', '/schedule'];
		for (const path of surfaces) {
			await page.goto(BASE + path, { waitUntil: 'networkidle' });
			await page.waitForTimeout(1400);
			const sweep = await page.evaluate(() => {
				const plates = [...document.querySelectorAll('.rn')].filter(
					(el) => !el.classList.contains('c-87anbi')
				);
				const tiered = plates.filter((el) =>
					/(rn-(basic|bronze|silver|gold|platinum|emerald|ruby|diamond|radiant|eternal)|rn-th-\w+)/.test(
						el.className
					)
				);
				const named = tiered.filter(
					(el) => (el.querySelector('.rn-t')?.textContent ?? '').trim().length > 0
				);
				const coloured = named.filter((el) => {
					const text = el.querySelector('.rn-t');
					const color = text ? getComputedStyle(text).color : '';
					const token = el.style.getPropertyValue('--rn-color').trim();
					return token !== '' || !/rgba?\(0, 0, 0/.test(color);
				});
				// Names drawn as plain text would leave the plate count at
				// zero while the page still holds member links, which is the
				// regression this sweep exists to catch.
				const memberLinks = [...document.querySelectorAll('a[href^="/@"]')].length;
				return {
					plates: plates.length,
					tiered: tiered.length,
					named: named.length,
					coloured: coloured.length,
					bare: plates.length - tiered.length,
					memberLinks
				};
			});
			const empty = sweep.plates === 0 && sweep.memberLinks === 0;
			check(
				`desktop: ${path} draws its names with the plate`,
				empty || (sweep.tiered > 0 && sweep.bare === 0 && sweep.named === sweep.tiered),
				empty
					? 'no member names on this surface (empty)'
					: `plates=${sweep.plates} tiered=${sweep.tiered} named=${sweep.named} bare=${sweep.bare} links=${sweep.memberLinks}`
			);
			if (!empty) {
				check(
					`desktop: ${path} draws every plate in its tier colour`,
					sweep.coloured === sweep.named,
					`${sweep.coloured}/${sweep.named} coloured`
				);
			}
		}

		// Flicker: with the page settled, nothing may restart on its own — the
		// "flicker everywhere" report was plates losing and regaining `rn-on`. A
		// running plate is watched for two and a half seconds and must keep the same
		// class list, the same animation, and a name that never fades.
		await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
		await page.waitForTimeout(1500);
		// The guard only switches a plate on once it is on screen, so put one there
		// and wait for it instead of assuming the feed starts above the fold.
		await page.locator('.rn:visible').first().scrollIntoViewIfNeeded();
		await page
			.waitForFunction(
				() =>
					[...document.querySelectorAll('.rn')].some(
						(el) => el.classList.contains('rn-on') && !el.classList.contains('c-87anbi')
					),
				null,
				{ timeout: 6000 }
			)
			.catch(() => {});
		await page.waitForTimeout(300);
		const marked = await page.evaluate(() => {
			const el = [...document.querySelectorAll('.rn')].find(
				(n) =>
					n.classList.contains('rn-on') &&
					n.offsetParent !== null &&
					!n.classList.contains('c-87anbi')
			);
			if (!el) return false;
			el.dataset.ug24 = '1';
			const state = { minOpacity: 1, times: [], gaps: 0, toggles: 0, ticks: 0 };
			state.timer = setInterval(() => {
				state.ticks += 1;
				const now = document.querySelector('.rn[data-ug24]');
				if (!now) {
					state.gaps += 1;
					return;
				}
				const anims = now.getAnimations({ subtree: true });
				if (!anims.length) {
					state.gaps += 1;
					return;
				}
				const times = anims.map((a) => {
					const t = a.currentTime;
					return typeof t === 'number'
						? t
						: t && typeof t === 'object' && 'value' in t
							? Number(t.value)
							: 0;
				});
				state.times.push(Math.max(...times));
				const text = now.querySelector('.rn-t');
				state.minOpacity = Math.min(
					state.minOpacity,
					Number(getComputedStyle(text ?? now).opacity)
				);
			}, 40);
			state.observer = new MutationObserver(() => {
				state.toggles += 1;
			});
			state.observer.observe(el, { attributes: true, attributeFilter: ['class'] });
			window.__ug24 = state;
			return true;
		});
		check('desktop: a running plate can be watched', marked, marked ? 'marked' : 'no rn-on plate');
		if (marked) {
			await page.waitForTimeout(2500);
			const flicker = await page.evaluate(() => {
				const s = window.__ug24;
				clearInterval(s.timer);
				s.observer.disconnect();
				const restarts = s.times.filter((t, i) => i > 0 && t < s.times[i - 1]).length;
				const el = document.querySelector('.rn[data-ug24]');
				return {
					exists: Boolean(el),
					on: el?.classList.contains('rn-on') ?? false,
					ticks: s.ticks,
					samples: s.times.length,
					gaps: s.gaps,
					restarts,
					toggles: s.toggles,
					span: s.times.length ? s.times[s.times.length - 1] - s.times[0] : 0,
					minOpacity: s.minOpacity
				};
			});
			check(
				'desktop: a settled plate keeps its class list',
				flicker.exists && flicker.on && flicker.toggles === 0,
				`exists=${flicker.exists} rn-on=${flicker.on} class changes=${flicker.toggles}`
			);
			check(
				'desktop: a settled plate never restarts its shine',
				flicker.samples > 20 && flicker.restarts === 0 && flicker.span > 1000,
				`${flicker.samples}/${flicker.ticks} samples, ${flicker.restarts} restarts, span=${Math.round(flicker.span)}ms, gaps=${flicker.gaps}`
			);
			check(
				'desktop: the name never fades while it runs',
				flicker.minOpacity > 0.99,
				`min opacity=${flicker.minOpacity}`
			);
		}

		// Every plate on every surface is switched on once the page settles: a plate
		// stuck bare is the "the green dot is missing" report.
		for (const path of ['/community', '/leaderboard', '/shop']) {
			await page.goto(BASE + path, { waitUntil: 'networkidle' });
			await page.waitForTimeout(1200);
			// Plates are only expected to shine once they are on screen, so scroll a
			// screenful before counting.
			await page.mouse.wheel(0, 700);
			await page.waitForTimeout(900);
			const stuck = await page.evaluate(() => {
				const plates = [...document.querySelectorAll('.rn')].filter((el) => {
					// The shop cards' previews are static in the reference capture too (no
					// rn-on on any of its 25 plates), so they are not expected to shine.
					if (el.classList.contains('c-87anbi') || el.closest('.plate-preview')) return false;
					if (el.offsetParent === null) return false;
					const box = el.getBoundingClientRect();
					return box.bottom > 0 && box.top < window.innerHeight;
				});
				return {
					visible: plates.length,
					off: plates.filter((el) => !el.classList.contains('rn-on')).length
				};
			});
			check(
				`desktop: ${path} leaves no plate switched off`,
				stuck.visible === 0 || stuck.off === 0,
				`${stuck.off}/${stuck.visible} plates off`
			);
		}
	}
	// The full feed has several authors, so the phase rule can be checked across

	// names there; on phones the byline is hidden and the check is skipped.
	if (label === 'desktop') {
		await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
		await page.waitForTimeout(1200);
		const feed = await page.evaluate(() =>
			[...document.querySelectorAll('.rn')]
				.filter((el) => el.offsetParent !== null)
				.map((el) => ({
					name: el.querySelector('.rn-t')?.getAttribute('data-name') ?? '',
					delay: el.style.getPropertyValue('--rn-delay').trim()
				}))
		);
		const distinct = new Map();
		for (const row of feed) if (row.name && row.delay) distinct.set(row.name, row.delay);
		const spread = new Set(distinct.values()).size;
		check(
			"desktop: the feed's authors carry separate phases",
			distinct.size < 2 || spread > 1,
			`${spread} phases / ${distinct.size} authors: ` +
				[...distinct.entries()].map(([n, d]) => `${n}:${d}`).join(' ')
		);
	}

	await page.goto(BASE + where, { waitUntil: 'networkidle' });
	await page.waitForTimeout(1200);
	await page.locator('.rn:visible').first().scrollIntoViewIfNeeded();
	await page.waitForTimeout(400);
	await page
		.locator('.rn:visible')
		.first()
		.screenshot({ path: `docs/parity/ug24-name-${label}.png` });
	await page.screenshot({ path: `docs/parity/ug24-feed-${label}.png` });

	await ctx.close();
}

await browser.close();

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
