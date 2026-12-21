/**
 * Signed-out user-simulation sweep of the watch page.
 *
 * Drives the same sequence of hover / click / focus / scroll actions against the
 * reference and against our build, and writes a before/after screenshot pair plus
 * a DOM measurement for each step, so the two runs can be diffed side by side.
 *
 *   node scripts/watch-sweep.mjs ref
 *   node scripts/watch-sweep.mjs our
 *
 * Screenshots land in docs/parity/e2e/sweep/<site>/ and the measurements in
 * measure.json next to them.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const SITES = {
	ref: 'https://reanime.cz/watch/one-piece-xamk74?ep=1&lang=dub',
	our: 'https://ch.4kun.top/watch/one-piece-xamk74?ep=1&lang=dub'
};

const site = process.argv[2] ?? 'our';
const base = SITES[site];
if (!base) throw new Error(`unknown site ${site}`);

const dir = `docs/parity/e2e/sweep/${site}`;
mkdirSync(dir, { recursive: true });

const settle = (page, ms = 450) => page.waitForTimeout(ms);

/** Screenshot the element plus a margin of context, or the viewport if it is gone. */
async function shot(page, name, selector) {
	const path = `${dir}/${name}.png`;
	try {
		const el = page.locator(selector).first();
		const box = await el.boundingBox({ timeout: 2000 });
		if (!box) throw new Error('no box');
		const clip = {
			x: Math.max(0, box.x - 24),
			y: Math.max(0, box.y - 24),
			width: Math.min(1440 - Math.max(0, box.x - 24), box.width + 48),
			height: Math.min(1400, box.height + 48)
		};
		await page.screenshot({ path, clip });
	} catch {
		await page.screenshot({ path });
	}
	return path;
}

/** Trimmed outerHTML of a region, so structural differences show up in the JSON. */
const html = (page, selector, max = 1400) =>
	page.evaluate(
		([sel, n]) => {
			const el = document.querySelector(sel);
			return el ? el.outerHTML.replace(/\s+/g, ' ').slice(0, n) : null;
		},
		[selector, max]
	);

const style = (page, selector, props) =>
	page.evaluate(
		([sel, keys]) => {
			const el = document.querySelector(sel);
			if (!el) return null;
			const cs = getComputedStyle(el);
			return Object.fromEntries(keys.map((k) => [k, cs[k]]));
		},
		[selector, props]
	);

const rect = (page, selector) =>
	page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
	}, selector);

const steps = [
	{
		name: '00-baseline',
		target: 'main',
		action: async () => {},
		measure: async (page) => ({
			stars: await page.evaluate(() =>
				[...document.querySelectorAll('button[aria-label^="Rate "]')]
					.map((e) => {
						const r = e.getBoundingClientRect();
						return r.width ? `${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)}` : null;
					})
					.filter(Boolean)
			),
			toolbar: await page.evaluate(() =>
				[...document.querySelectorAll('.tb-slot, [aria-label="Theater Mode"]')]
					.slice(0, 10)
					.map((e) => (e.textContent || '').trim().slice(0, 14))
			)
		})
	},
	{
		name: '01-theater-hover',
		target: '[aria-label="Theater Mode"]',
		action: async (page) => {
			await page.locator('[aria-label="Theater Mode"]:visible').first().hover();
			await settle(page);
		},
		measure: async (page) => ({
			tip: await html(page, '[aria-label="Theater Mode"] ~ div, .group\\/tip', 300),
			btn: await style(page, '[aria-label="Theater Mode"]', ['backgroundColor', 'color'])
		})
	},
	{
		name: '02-theater-pressed',
		target: '[aria-label="Theater Mode"]',
		action: async (page) => {
			await page.locator('[aria-label="Theater Mode"]:visible').first().click();
			await settle(page, 900);
		},
		measure: async (page) => ({
			aside: await rect(page, 'aside.watch-episodes-enter, aside'),
			player: await rect(page, 'video, iframe'),
			label: await page.evaluate(() => document.querySelector('[aria-label="Theater Mode"]')?.getAttribute('title'))
		})
	},
	{
		name: '03-theater-restore',
		target: '[aria-label="Theater Mode"]',
		reload: true,
		action: async () => {},
		measure: async (page) => ({ aside: await rect(page, 'aside.watch-episodes-enter, aside') })
	},
	{
		name: '03b-theater-off',
		target: '[aria-label="Theater Mode"]',
		action: async (page) => {
			await page.evaluate(() => document.querySelector('[aria-label="Theater Mode"]')?.click());
			await settle(page, 900);
		},
		measure: async (page) => ({ aside: await rect(page, 'aside.watch-episodes-enter, aside') })
	},
	{
		name: '04-keys-panel',
		target: '[aria-label="Keyboard Shortcuts"]',
		reload: true,
		action: async (page) => {
			await page.evaluate(() => document.querySelector('[aria-label="Keyboard Shortcuts"]')?.click());
			await settle(page, 700);
		},
		measure: async (page) => ({
			panel: await html(page, '[role="dialog"]', 1200),
			dialogs: await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length)
		})
	},
	{
		name: '05-keys-close',
		target: '[role="dialog"]',
		action: async (page) => {
			await page.keyboard.press('Escape');
			await settle(page, 500);
		},
		measure: async (page) => ({
			dialogs: await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length)
		})
	},
	{
		name: '06-w2g-dialog',
		target: '[aria-label="Create Watch2Gether Room"]',
		action: async (page) => {
			await page.locator('[aria-label="Create Watch2Gether Room"]:visible').first().click();
			await settle(page, 900);
		},
		measure: async (page) => ({
			dialog: await rect(page, '[role="dialog"]'),
			heading: await page.evaluate(
				() => document.querySelector('[role="dialog"] h2, [role="dialog"] h3')?.textContent?.trim() ?? null
			),
			fields: await page.evaluate(() => document.querySelectorAll('[role="dialog"] input').length),
			html: await html(page, '[role="dialog"]', 900)
		})
	},
	{
		name: '07-w2g-cancel',
		target: '[role="dialog"]',
		action: async (page) => {
			const cancel = page.locator('[role="dialog"] button', { hasText: /cancel|close/i }).first();
			if (await cancel.count()) await cancel.click();
			else await page.keyboard.press('Escape');
			await settle(page, 600);
		},
		measure: async (page) => ({
			dialogs: await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length)
		})
	},
	{
		name: '08-autoplay-toggle',
		target: '[aria-label="Auto Play"]',
		action: async (page) => {
			await page.locator('[aria-label="Auto Play"]:visible').first().click();
			await settle(page);
		},
		measure: async (page) => ({
			label: await page.evaluate(() => document.querySelector('[aria-label="Auto Play"]')?.textContent?.trim()),
			color: await style(page, '[aria-label="Auto Play"]', ['color'])
		})
	},
	{
		name: '09-autonext-toggle',
		target: '[aria-label="Auto Next"]',
		action: async (page) => {
			await page.locator('[aria-label="Auto Next"]:visible').first().click();
			await settle(page);
		},
		measure: async (page) => ({ color: await style(page, '[aria-label="Auto Next"]', ['color']) })
	},
	{
		name: '10-autoskip-toggle',
		target: '[aria-label="Auto Skip Intro & Outro"]',
		action: async (page) => {
			await page.locator('[aria-label="Auto Skip Intro & Outro"]:visible').first().click();
			await settle(page);
		},
		measure: async (page) => ({ color: await style(page, '[aria-label="Auto Skip Intro & Outro"]', ['color']) })
	},
	{
		name: '11-watchlist-guest',
		target: '[aria-label="Add to Watchlist"]',
		action: async (page) => {
			await page.locator('[aria-label="Add to Watchlist"]:visible').first().click();
			await settle(page, 900);
		},
		measure: async (page) => ({
			dialog: await rect(page, '[role="dialog"]'),
			heading: await page.evaluate(
				() => document.querySelector('[role="dialog"] h2, [role="dialog"] h3')?.textContent?.trim() ?? null
			),
			menu: await page.evaluate(() => document.querySelectorAll('[role="menu"]').length)
		})
	},
	{
		name: '12-watchlist-close',
		target: '[role="dialog"]',
		action: async (page) => {
			await page.keyboard.press('Escape');
			await settle(page, 600);
		},
		measure: async (page) => ({ dialogs: await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length) })
	},
	{
		name: '13-report-open',
		target: '[aria-label="Report an Issue"]',
		action: async (page) => {
			await page.locator('[aria-label="Report an Issue"]:visible').first().click();
			await settle(page, 800);
		},
		measure: async (page) => ({
			dialog: await rect(page, '[role="dialog"]'),
			html: await html(page, '[role="dialog"]', 1800)
		})
	},
	{
		name: '14-report-reason',
		target: '[role="dialog"]',
		action: async (page) => {
			const radios = page.locator('[role="dialog"] input[type="radio"], [role="dialog"] [role="radio"]');
			if (await radios.count()) await radios.nth(1).click({ force: true });
			await settle(page);
		},
		measure: async (page) => ({
			checked: await page.evaluate(
				() => document.querySelector('[role="dialog"] input[type="radio"]:checked')?.value ?? null
			),
			selected: await page.evaluate(
				() => document.querySelector('[role="dialog"] [role="radio"][aria-checked="true"]')?.textContent?.trim() ?? null
			)
		})
	},
	{
		name: '15-report-textarea',
		target: '[role="dialog"]',
		action: async (page) => {
			const ta = page.locator('[role="dialog"] textarea').first();
			if (await ta.count()) await ta.focus();
			await settle(page, 300);
		},
		measure: async (page) => ({
			textarea: await style(page, '[role="dialog"] textarea', ['borderColor', 'outlineColor', 'height'])
		})
	},
	{
		name: '16-report-close',
		target: '[role="dialog"]',
		action: async (page) => {
			const cancel = page.locator('[role="dialog"] button', { hasText: /cancel|close/i }).first();
			if (await cancel.count()) await cancel.click();
			else await page.keyboard.press('Escape');
			await settle(page, 600);
		},
		measure: async (page) => ({ dialogs: await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length) })
	},
	{
		name: '17-rating-hover',
		target: '[aria-label="Rate 7 out of 10"]',
		reload: true,
		action: async (page) => {
			await page.evaluate(() => {
				document.querySelector('[aria-label="Rate 7 out of 10"]')?.scrollIntoView({ block: 'center' });
			});
			await settle(page, 400);
			await page.locator('[aria-label="Rate 7 out of 10"]:visible').first().hover({ force: true });
			await settle(page);
		},
		measure: async (page) => ({
			row: await rect(page, '[aria-label="Rate 7 out of 10"]'),
			rowBox: await rect(page, '[aria-label="Rate 1 out of 10"]'),
			stars: await page.evaluate(() =>
				[...document.querySelectorAll('button[aria-label^="Rate "]')]
					.slice(0, 10)
					.map((e) => {
						const r = e.getBoundingClientRect();
						return r.width ? `${Math.round(r.width)}x${Math.round(r.height)}` : null;
					})
			)
		})
	},
	{
		name: '18-rating-click-guest',
		target: '[aria-label="Rate 7 out of 10"]',
		action: async (page) => {
			await page.locator('[aria-label="Rate 7 out of 10"]:visible').first().click({ force: true });
			await settle(page, 900);
		},
		measure: async (page) => ({
			dialog: await rect(page, '[role="dialog"]'),
			heading: await page.evaluate(
				() => document.querySelector('[role="dialog"] h2, [role="dialog"] h3')?.textContent?.trim() ?? null
			),
			toast: await page.evaluate(
				() => document.querySelector('[class*="toast" i]')?.textContent?.trim().slice(0, 80) ?? null
			)
		})
	},
	{
		name: '19-rating-close',
		target: 'body',
		action: async (page) => {
			await page.keyboard.press('Escape');
			await settle(page, 600);
		},
		measure: async (page) => ({ dialogs: await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length) })
	},
	{
		name: '20-ep-search',
		target: 'aside',
		action: async (page) => {
			await page.locator('input[placeholder*="Search episodes"]').first().fill('luffy');
			await settle(page, 700);
		},
		measure: async (page) => ({
			count: await page.evaluate(() => document.querySelectorAll('aside [data-episode]').length),
			last: await page.evaluate(
				() => [...document.querySelectorAll('aside [data-episode]')].at(-1)?.getAttribute('data-episode') ?? null
			)
		})
	},
	{
		name: '21-ep-empty',
		target: 'aside',
		action: async (page) => {
			await page.locator('input[placeholder*="Search episodes"]').first().fill('zzz');
			await settle(page, 600);
		},
		measure: async (page) => ({
			count: await page.evaluate(() => document.querySelectorAll('aside [data-episode]').length),
			empty: await page.evaluate(() => !!document.querySelector('aside h3')?.textContent?.includes('No episodes found')),
			html: await html(page, 'aside h3', 120)
		})
	},
	{
		name: '22-ep-clear',
		target: 'aside',
		action: async (page) => {
			const btn = page.locator('aside button', { hasText: /clear search/i }).first();
			if (await btn.count()) await btn.click();
			else await page.locator('input[placeholder*="Search episodes"]').first().fill('');
			await settle(page, 600);
		},
		measure: async (page) => ({ count: await page.evaluate(() => document.querySelectorAll('aside [data-episode]').length) })
	},
	{
		name: '23-ep-view-toggle',
		target: '[aria-label="Toggle episode view"]',
		action: async (page) => {
			await page.locator('[aria-label="Toggle episode view"]:visible').first().click();
			await settle(page, 700);
		},
		measure: async (page) => ({
			cards: await page.evaluate(() => document.querySelectorAll('aside .ep-card').length),
			cells: await page.evaluate(() => document.querySelectorAll('aside [data-episode]').length),
			first: await rect(page, 'aside .ep-card')
		})
	},
	{
		name: '24-ep-spoiler',
		target: '[aria-label="Toggle spoiler shield"]',
		action: async (page) => {
			await page.locator('[aria-label="Toggle spoiler shield"]:visible').first().click();
			await settle(page, 600);
		},
		measure: async (page) => ({
			shielded: await page.evaluate(() => document.querySelectorAll('aside .ep-desc.is-shielded').length),
			filter: await style(page, 'aside .ep-desc.is-shielded', ['filter', 'userSelect'])
		})
	},
	{
		name: '25-ep-range-open',
		target: 'aside .relative',
		reload: true,
		action: async (page) => {
			await page.evaluate(() => {
				const btn = [...document.querySelectorAll('aside button, button')].find((b) =>
					/^\s*\d+-\d+\s*$/.test(b.textContent ?? '')
				);
				btn?.click();
			});
			await settle(page, 700);
		},
		measure: async (page) => ({
			listbox: await rect(page, 'aside [role="listbox"]'),
			options: await page.evaluate(() => document.querySelectorAll('aside [role="option"]').length),
			html: await html(page, 'aside [role="listbox"]', 400)
		})
	},
	{
		name: '26-ep-range-select',
		target: 'aside [role="listbox"]',
		action: async (page) => {
			const opts = page.locator('aside [role="option"]');
			if (await opts.count() > 1) await opts.nth(1).click();
			await settle(page, 700);
		},
		measure: async (page) => ({
			label: await page.evaluate(
				() => [...document.querySelectorAll('aside button')].map((b) => b.textContent.trim()).find((t) => /^\d+-\d+$/.test(t)) ?? null
			),
			first: await page.evaluate(() => document.querySelector('aside [data-episode]')?.getAttribute('data-episode'))
		})
	},
	{
		name: '27-ep-scroll',
		target: 'aside',
		action: async (page) => {
			await page.evaluate(() => {
				const c = document.querySelector('aside [data-episodes-container]');
				if (c) c.scrollTop = c.scrollHeight;
			});
			await settle(page, 500);
		},
		measure: async (page) => ({
			scrollTop: await page.evaluate(
				() => document.querySelector('aside [data-episodes-container]')?.scrollTop ?? null
			),
			scrollHeight: await page.evaluate(
				() => document.querySelector('aside [data-episodes-container]')?.scrollHeight ?? null
			)
		})
	},
	{
		name: '28-about',
		target: 'main',
		action: async (page) => {
			const more = page.locator('button', { hasText: /read more|show more/i }).first();
			if (await more.count()) {
				await more.scrollIntoViewIfNeeded();
				await more.click();
			}
			await settle(page, 600);
		},
		measure: async (page) => ({
			more: await page.evaluate(() => {
				const b = [...document.querySelectorAll('button')].find((x) => /read more|show less|show more/i.test(x.textContent));
				return b ? b.textContent.trim() : null;
			})
		})
	},
	{
		name: '29-related-hover',
		target: 'a[href*="/anime/"]',
		action: async (page) => {
			const box = await page.evaluate(() => {
				const cards = [...document.querySelectorAll('a[href*="/anime/"]')].filter(
					(e) => e.getBoundingClientRect().width > 0
				);
				const el = cards[cards.length - 1];
				if (!el) return null;
				el.scrollIntoView({ block: 'center' });
				const r = el.getBoundingClientRect();
				return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
			});
			await settle(page, 400);
			if (box) await page.mouse.move(box.x, box.y);
			await settle(page);
		},
		measure: async (page) => ({
			card: await rect(page, 'a[href*="/anime/"]'),
			scale: await style(page, 'a[href*="/anime/"]', ['transform', 'borderColor'])
		})
	},
	{
		name: '30-comments',
		target: 'main',
		action: async (page) => {
			await page.evaluate(() => {
				const h = [...document.querySelectorAll('h2, h3')].find((x) => /comment/i.test(x.textContent));
				h?.scrollIntoView({ block: 'center' });
			});
			await settle(page, 800);
		},
		measure: async (page) => ({
			sort: await page.evaluate(() => {
				const s = document.querySelector('select, [role="combobox"]');
				return s ? { tag: s.tagName, text: s.textContent.trim().slice(0, 40), value: s.value ?? null } : null;
			}),
			composer: await rect(page, 'textarea'),
			like: await rect(page, 'button[aria-label="Like"], button[aria-label="like"]'),
			heading: await page.evaluate(() => {
				const h = [...document.querySelectorAll('h2, h3')].find((x) => /comment/i.test(x.textContent));
				return h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : null;
			})
		})
	},
	{
		name: '31-comments-sort-open',
		target: 'main',
		action: async (page) => {
			const sel = page.locator('select').first();
			if (await sel.count()) await sel.selectOption({ index: 1 }).catch(() => {});
			const combo = page.locator('[role="combobox"]').first();
			if (!(await sel.count()) && (await combo.count())) await combo.click();
			await settle(page, 600);
		},
		measure: async (page) => ({
			options: await page.evaluate(() => document.querySelectorAll('[role="option"], option').length)
		})
	},
	{
		name: '32-page-bottom',
		target: 'body',
		action: async (page) => {
			await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
			await settle(page, 900);
		},
		measure: async (page) => ({
			height: await page.evaluate(() => document.body.scrollHeight),
			footer: await page.evaluate(() => !!document.querySelector('footer'))
		})
	}
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const results = {};

await page.goto(base, { waitUntil: 'load', timeout: 120000 });
await page.waitForTimeout(site === 'ref' ? 9000 : 4000);
await page.evaluate(() => window.scrollTo(0, 0));

for (const step of steps) {
	const entry = { name: step.name };
	try {
		if (step.reload) {
			await page.goto(base, { waitUntil: 'load', timeout: 120000 });
			await page.waitForTimeout(site === 'ref' ? 8000 : 3500);
			await page.evaluate(() => window.scrollTo(0, 0));
		}
		entry.before = await shot(page, `${step.name}-before`, step.target);
		await step.action(page);
		entry.after = await shot(page, `${step.name}-after`, step.target);
		entry.measure = step.measure ? await step.measure(page) : null;
	} catch (err) {
		entry.error = String(err).slice(0, 200);
	}
	results[step.name] = entry;
	console.log(step.name, entry.error ? `ERROR ${entry.error}` : 'ok');
}

writeFileSync(`${dir}/measure.json`, JSON.stringify(results, null, 1));
await browser.close();
console.log(`wrote ${dir}/measure.json`);
