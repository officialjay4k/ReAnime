import { chromium } from 'playwright';

const B = process.env.B ?? 'http://127.0.0.1:12003';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(B + '/profile/preferences', { waitUntil: 'load' });
await page.waitForTimeout(2500);

const out = await page.evaluate(() => {
	const blend = (fg, bg) => ({
		r: fg.r * fg.a + bg.r * (1 - fg.a),
		g: fg.g * fg.a + bg.g * (1 - fg.a),
		b: fg.b * fg.a + bg.b * (1 - fg.a),
		a: 1
	});
	const parse = (c) => {
		const m = c.match(/rgba?\(([^)]+)\)/);
		if (!m) return { r: 0, g: 0, b: 0, a: 0 };
		const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
		return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
	};
	const lum = ({ r, g, b }) => {
		const c = [r, g, b].map((v) => {
			const x = v / 255;
			return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
		});
		return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
	};
	const ratio = (a, b) => {
		const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
		return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
	};
	const paintBack = (el) => {
		const layers = [];
		for (let n = el; n; n = n.parentElement) {
			const c = parse(getComputedStyle(n).backgroundColor);
			if (c.a > 0) layers.push(c);
		}
		let base = { r: 10, g: 10, b: 10, a: 1 };
		for (const l of layers.reverse()) base = blend(l, base);
		return base;
	};
	return [...document.querySelectorAll('.tier-btn')].map((el) => {
		const st = getComputedStyle(el);
		const fgRaw = parse(st.color);
		const bg = paintBack(el);
		const opacity = (() => {
			let o = 1;
			for (let n = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
			return Math.round(o * 100) / 100;
		})();
		const fg = blend({ ...fgRaw, a: fgRaw.a * opacity }, bg);
		return {
			text: (el.textContent || '').trim(),
			checked: el.getAttribute('aria-checked'),
			disabled: el.disabled,
			inert: Boolean(el.closest('[inert]')),
			color: st.color,
			pageOpacity: opacity,
			bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
			ratio: ratio(fg, bg)
		};
	});
});
console.log(out);
await browser.close();
