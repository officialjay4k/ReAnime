// fallen: the Seraph effect cut short.
//
// It opens exactly like Seraph — the same gold wings unfolding feather by
// feather, the same gold halo dropping over the avatar, the same warm wash,
// rays and falling gold feathers across the banner. One beat later (1.9s) a
// slash crosses the middle of the halo and the left wing. The left wing and the
// left half of the halo are severed: they drop away and go out. What is left
// loses its light slowly — the right wing and the right half of the halo turn
// black from the top down while the gold behind them is eaten by dark clouds
// and the falling gold feathers are replaced by dark ones rising.
//
// The corruption is deliberately slow (the cut lands at 1.9s and the darkening
// runs until ~5.4s): the point is that you watch the light go out, not that it
// has gone. `t0` is where the loops take over.

const GRID = [
	{ t: '22.98 -92.18', s: 0.9, a: 2 },
	{ t: '22.29 -89.41', s: 0.92, a: 11 },
	{ t: '21.14 -84.8', s: 0.88, a: 20 },
	{ t: '19.54 -78.35', s: 0.8, a: 29 },
	{ t: '17.47 -70.06', s: 0.7, a: 38 },
	{ t: '14.71 -58.99', s: 0.6, a: 48 },
	{ t: '11.95 -47.93', s: 0.52, a: 58 },
	{ t: '9.19 -36.87', s: 0.46, a: 67 },
	{ t: '6.44 -25.81', s: 0.42, a: 75 },
	{ t: '3.91 -15.67', s: 0.38, a: 82 }
];

type Tone = 'gold' | 'dark';

// Seraph's palette and the fallen one, so the same geometry can be painted
// twice: once gold, and once black over the top of it.
const TONES: Record<
	Tone,
	{
		main: string;
		tip: string;
		edge: string;
		edgeW: number;
		vein: string;
		veinOp: number;
		tipEdge: string;
		tipEdgeOp: number;
		tipEdgeW: number;
		arm: string;
	}
> = {
	gold: {
		main: '<stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#fffbeb"/><stop offset=".88" stop-color="#fde68a"/><stop offset="1" stop-color="#fbcfe8"/>',
		tip: '<stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff7d6"/>',
		edge: '#f5d680',
		edgeW: 1.2,
		vein: '#f5d680',
		veinOp: 0.7,
		tipEdge: '#fde68a',
		tipEdgeOp: 0.8,
		tipEdgeW: 1.6,
		arm: '#fff'
	},
	dark: {
		main: '<stop offset="0" stop-color="#05030a"/><stop offset=".45" stop-color="#1b1029"/><stop offset=".82" stop-color="#2e1a4d"/><stop offset="1" stop-color="#4c1d95"/>',
		tip: '<stop offset="0" stop-color="#0a0612"/><stop offset="1" stop-color="#7c3aed"/>',
		edge: '#3b1d63',
		edgeW: 1.1,
		vein: '#6d28d9',
		veinOp: 0.55,
		tipEdge: '#a78bfa',
		tipEdgeOp: 0.7,
		tipEdgeW: 1.4,
		arm: '#0a0612'
	}
};

/** One wing: ten feathers and six tips on a shared arm. `uid` keeps the
 *  gradient ids apart when the same wing is drawn twice. */
function wing(uid: string, tone: Tone) {
	const p = TONES[tone];
	const main = `fa-m-${uid}`;
	const tip = `fa-t-${uid}`;

	const feathers = GRID.map(
		(f, i) =>
			`<g transform="translate(${f.t})"><g class="z-sf z-io" style="--a:${f.a}deg;--i:${i}">` +
			`<path transform="scale(${f.s})" d="M0 0C7 -20 10 -64 2.5 -100C-6.5 -76 -8 -30 0 0z" fill="url(#${main})" stroke="${p.edge}" stroke-width="${p.edgeW}"/>` +
			`<path transform="scale(${f.s})" d="M0 0L2.5 -94" stroke="${p.vein}" stroke-opacity="${p.veinOp}" stroke-width="1"/>` +
			`</g></g>`
	).join('');

	const tips = GRID.slice(0, 6)
		.map(
			(f, i) =>
				`<g transform="translate(${f.t})"><g class="z-sf z-io" style="--a:${f.a + 5}deg;--i:${i + 2}">` +
				`<path transform="scale(${(f.s * 0.5).toFixed(2)})" d="M0 0C7 -20 10 -64 2.5 -100C-6.5 -76 -8 -30 0 0z" fill="url(#${tip})" stroke="${p.tipEdge}" stroke-opacity="${p.tipEdgeOp}" stroke-width="${p.tipEdgeW}"/>` +
				`</g></g>`
		)
		.join('');

	return (
		`<svg class="z-fa-wing" viewBox="-30 -205 240 240" aria-hidden="true"><defs>` +
		`<linearGradient id="${main}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-100">${p.main}</linearGradient>` +
		`<linearGradient id="${tip}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-100">${p.tip}</linearGradient>` +
		`</defs>${feathers}${tips}` +
		`<path class="z-sf-arm z-io" d="M0 0Q4.6 -55.31 22.98 -92.18" fill="none" stroke="${p.arm}" stroke-width="5" stroke-linecap="round"/>` +
		`</svg>`
	);
}

// Seraph's falling gold feathers, kept for the opening beat.
const GOLD_FALL = [
	{ x: 16.37, t: 6000, n: 120, d: -4228, ts: 2900, ns: 58, sw: 1.14, r: 23, s: 1.5 },
	{ x: 46.32, t: 6000, n: 120, d: -2718, ts: 2500, ns: 50, sw: 1.79, r: 22, s: 1.4 },
	{ x: 6.8, t: 6000, n: 120, d: -1600, ts: 2000, ns: 40, sw: 1.65, r: 37, s: 1.13 },
	{ x: 94.24, t: 6000, n: 120, d: -378, ts: 2100, ns: 42, sw: 1.99, r: 26, s: 1.3 },
	{ x: 49.78, t: 7000, n: 140, d: -4548, ts: 2600, ns: 52, sw: 2.44, r: 30, s: 0.99 },
	{ x: 48.98, t: 6000, n: 120, d: -1163, ts: 2900, ns: 58, sw: 2.51, r: 30, s: 1.34 }
];

const goldFall = GOLD_FALL.map(
	(f) =>
		`<span class="z-fw" style="--x:${f.x}%;--t:${f.t}ms;--n:${f.n};--d:${f.d}ms">` +
		`<i class="z-fa-gf" style="--ts:${f.ts}ms;--ns:${f.ns};--sw:${f.sw}cqw;--r:${f.r}deg;--s:${f.s}"></i>` +
		`</span>`
).join('');

// The dark feathers that take over, rising instead of falling.
const RISING = [
	{ x: 18.4, t: 7200, n: 144, d: -4200, ts: 2900, ns: 58, sw: 1.14, r: 23, s: 1.4 },
	{ x: 44.2, t: 6400, n: 128, d: -2718, ts: 2500, ns: 50, sw: 1.79, r: 22, s: 1.2 },
	{ x: 8.6, t: 8200, n: 164, d: -1600, ts: 2000, ns: 40, sw: 1.65, r: 37, s: 1.0 },
	{ x: 88.3, t: 7000, n: 140, d: -378, ts: 2100, ns: 42, sw: 1.99, r: 26, s: 1.1 },
	{ x: 52.7, t: 9000, n: 180, d: -4548, ts: 2600, ns: 52, sw: 2.44, r: 30, s: 0.9 },
	{ x: 30.5, t: 7600, n: 152, d: -1163, ts: 2900, ns: 58, sw: 2.51, r: 30, s: 1.15 }
];

const risingFeathers = RISING.map(
	(f) =>
		`<span class="z-fw z-up" style="--x:${f.x}%;--t:${f.t}ms;--n:${f.n};--d:${f.d}ms">` +
		`<i class="z-fa-f" style="--ts:${f.ts}ms;--ns:${f.ns};--sw:${f.sw}cqw;--r:${f.r}deg;--s:${f.s}"></i>` +
		`</span>`
).join('');

const RAYS = [
	{ x: 16, w: 6, a: 15, d: 250, ph: 0 },
	{ x: 38, w: 3.5, a: 12, d: 420, ph: -2100 },
	{ x: 56, w: 8, a: 14, d: 330, ph: -3900 },
	{ x: 74, w: 4.5, a: 11, d: 480, ph: -1200 },
	{ x: 88, w: 6.5, a: 13, d: 380, ph: -5000 }
];

const rays = RAYS.map(
	(r) =>
		`<div class="z-fa-ray z-io" style="--x:${r.x}%;--w:${r.w}cqw;--a:${r.a}deg;--d:${r.d}ms">` +
		`<i class="z-lp" style="--ph:${r.ph}ms"></i></div>`
).join('');

const CLOUDS = [
	{ x: 2, w: 52, d: 0, o: 0.8 },
	{ x: 34, w: 66, d: -3200, o: 0.6 },
	{ x: 64, w: 54, d: -6800, o: 0.72 }
];

const clouds = CLOUDS.map(
	(c) =>
		`<div class="z-fa-cloud z-io" style="--x:${c.x}%;--w:${c.w}%;--d:${c.d}ms;--o:${c.o}"></div>`
).join('');

export default {
	t0: 5600,
	b:
		`<div class="z-bleed">` +
		`<div class="z-full z-fa-gold z-io"></div>` +
		`<div class="z-full z-fa-tint z-io"></div>` +
		`</div>` +
		`<div class="z-art">` +
		`<div class="z-fa-rays z-in">${rays}</div>` +
		`<div class="z-fa-goldfall z-in">${goldFall}</div>` +
		`<div class="z-fa-sky z-in">${clouds}</div>` +
		`<div class="z-fa-rise z-in">${risingFeathers}</div>` +
		`</div>`,
	ab:
		`<div class="z-fa-glow z-io"></div>` +
		`<div class="z-fa-glow-dark z-io"></div>` +
		`<div class="z-fa-beam z-in"></div>` +
		`<div class="z-fa-w">${wing('r', 'gold')}</div>` +
		`<div class="z-fa-w z-fa-wl z-fa-cut">${wing('l', 'gold')}</div>` +
		`<div class="z-fa-w z-fa-dark">${wing('dr', 'dark')}</div>`,
	af:
		`<div class="z-fa-halo z-io">` +
		`<i class="z-fa-hl z-lp"></i>` +
		`<i class="z-fa-hr z-lp"></i>` +
		`<i class="z-fa-hd z-lp"></i>` +
		`</div>` +
		`<div class="z-fa-slash z-in"></div>` +
		`<div class="z-fa-flash z-in"></div>`,
	css: `
.pfx-fallen .pfx{--feather:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2020%2060%22%3E%3Cpath%20d%3D%22M10%2058C3%2044%201%2022%2010%202c9%2020%207%2042%200%2056z%22%20fill%3D%22%232a1240%22%2F%3E%3Cpath%20d%3D%22M10%2058V8%22%20stroke%3D%22%23a78bfa%22%20stroke-width%3D%221.1%22%20stroke-opacity%3D%22.85%22%2F%3E%3C%2Fsvg%3E");--feather-gold:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2020%2060%22%3E%3Cpath%20d%3D%22M10%2058C3%2044%201%2022%2010%202c9%2020%207%2042%200%2056z%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M10%2058V8%22%20stroke%3D%22%23fde68a%22%20stroke-width%3D%221.2%22%2F%3E%3C%2Fsvg%3E");}
.pfx-fallen .pfx .z-sf-arm{animation: pfx-fx-in .5s .55s both;}

/* The shop card holds one frame. For this effect the frame worth holding is
   the settled one, long after the cut, not the first beat of the gold. */
.chshop .pfx-fallen .pfx-still *{animation-delay: -6200ms !important;}

/* ── Banner: gold, then ash ─────────────────────────────────────────────── */
.pfx-fallen .pfx .z-fa-gold{background: linear-gradient(180deg, rgb(255 236 170 / .32), rgb(255 236 170 / .07) 55%, transparent 75%); animation: fa-gold 5.6s .1s linear both;}
.pfx-fallen .pfx .z-fa-tint{background: linear-gradient(180deg, rgb(24 8 44 / .55), rgb(10 5 18 / .34) 52%, transparent 78%); animation: fa-dark 5.4s .3s linear both;}
.pfx-fallen .pfx .z-fa-rays{position: absolute; inset: 0; animation: fa-rays 5.2s .2s linear both;}
.pfx-fallen .pfx .z-fa-ray{position: absolute; top: -30%; left: var(--x); width: var(--w); height: 170%; transform: rotate(var(--a)); transform-origin: 50% 0;}
.pfx-fallen .pfx .z-fa-ray i{position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 248 220 / .4), transparent); -webkit-mask-image: linear-gradient(180deg, #000, transparent 86%); mask-image: linear-gradient(180deg, #000, transparent 86%); animation: pfx-fx-breath 6s steps(60, end) var(--ph) infinite alternate;}
.pfx-fallen .pfx .z-fa-goldfall{position: absolute; inset: 0; animation: fa-goldfall 5s .1s linear both;}
.pfx-fallen .pfx .z-fa-gf{width: calc(var(--s) * max(1.3cqw, 8px)); aspect-ratio: 1 / 3; background: var(--feather-gold) center / contain no-repeat; filter: drop-shadow(0 0 4px rgb(253 230 138 / .8));}
.pfx-fallen .pfx .z-fa-sky{position: absolute; inset: -10% -10% 20%; animation: fa-sky 3.6s 1.9s linear both;}
.pfx-fallen .pfx .z-fa-cloud{position: absolute; top: 8%; left: var(--x); width: var(--w); height: 62%; opacity: var(--o); border-radius: 50%; background: radial-gradient(60% 70% at 40% 40%, rgb(126 34 206 / .62), rgb(16 8 28 / .55) 60%, transparent 80%); filter: blur(9px); animation: kfallen-cloud 26s var(--d) ease-in-out infinite alternate;}
.pfx-fallen .pfx .z-fa-rise{position: absolute; inset: 0; animation: fa-rise 3.4s 2.2s linear both;}
.pfx-fallen .pfx .z-fa-f{width: calc(var(--s) * max(1.3cqw, 8px)); aspect-ratio: 1 / 3; background: var(--feather) center / contain no-repeat; filter: drop-shadow(0 0 4px rgb(139 92 246 / .55));}

/* ── Around the avatar ──────────────────────────────────────────────────── */
.pfx-fallen .pfx .z-fa-glow{position: absolute; left: -1.7em; top: -2.8em; width: 3.4em; height: 3.4em; border-radius: 50%; background: radial-gradient(circle, rgb(253 230 138 / .55) 0%, rgb(253 230 138 / .18) 40%, transparent 66%); animation: fa-glow 5.4s .5s linear both;}
.pfx-fallen .pfx .z-fa-glow-dark{position: absolute; left: -1.7em; top: -2.8em; width: 3.4em; height: 3.4em; border-radius: 50%; background: radial-gradient(circle, rgb(139 92 246 / .45) 0%, rgb(76 29 149 / .22) 42%, transparent 68%); animation: fa-fade-in 3.4s 2s linear both;}
.pfx-fallen .pfx .z-fa-beam{position: absolute; left: -.62em; top: -4.4em; width: 1.24em; height: 4.9em; background: linear-gradient(90deg, transparent, rgb(255 251 235 / .85) 30%, #fff 50%, rgb(255 251 235 / .85) 70%, transparent); -webkit-mask-image: linear-gradient(to bottom, transparent, #000 35%, #000 88%, transparent); mask-image: linear-gradient(to bottom, transparent, #000 35%, #000 88%, transparent); opacity: 0; animation: fa-beam 1.5s .1s forwards;}
.pfx-fallen .pfx .z-fa-w{position: absolute; width: 0; height: 0; left: .16em; top: .1em;}
.pfx-fallen .pfx .z-fa-wl{left: -.16em; transform: scaleX(-1);}
.pfx-fallen .pfx .z-fa-wing{position: absolute; left: -.3em; top: -2.05em; width: 2.4em; height: 2.4em; overflow: visible; transform-origin: .3em 2.05em; filter: drop-shadow(0 0 .08em rgb(253 230 138 / .75)); animation: fa-breathe 3.2s steps(64, end) var(--t0) infinite alternate;}
.pfx-fallen .pfx .z-sf{transform: rotate(var(--a)); transform-origin: 0px 0px; animation: fa-open .95s calc(.5s + var(--i) * 60ms) cubic-bezier(.2,1.35,.35,1) backwards;}

/* The severed wing: drops, turns black on the way down, and is gone. */
.pfx-fallen .pfx .z-fa-cut{animation: fa-sever 2.6s 2s cubic-bezier(.4,0,.6,1) forwards;}
.pfx-fallen .pfx .z-fa-cut .z-fa-wing{animation: fa-breathe 3.2s steps(64, end) var(--t0) infinite alternate, fa-doom 2.6s 2s ease-in forwards;}

/* The survivor: black laid over the gold from the top of the wing down. The
   wipe is a mask whose solid band is dragged down the wing's own box. */
.pfx-fallen .pfx .z-fa-dark .z-fa-wing{filter: drop-shadow(0 0 .1em rgb(139 92 246 / .9)); -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 34%, transparent 46%); mask-image: linear-gradient(180deg, #000 0%, #000 34%, transparent 46%); -webkit-mask-size: 100% 300%; mask-size: 100% 300%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-position: 0% 100%; mask-position: 0% 100%; animation: fa-breathe 3.2s steps(64, end) var(--t0) infinite alternate, fa-wipe 3s 2.35s ease-out forwards;}

/* Half a halo: the left half cut away, the right half losing its light. */
.pfx-fallen .pfx .z-fa-halo{position: absolute; left: -.37em; top: -.92em; width: .74em; height: .2em; animation: fa-halo .7s 1.15s cubic-bezier(.2,1.5,.4,1) backwards;}
.pfx-fallen .pfx .z-fa-halo i{position: absolute; inset: 0; border-radius: 50%; border: .034em solid #fde68a; box-shadow: 0 0 .1em #fbbf24, 0 0 .22em rgb(251 191 36 / .6), inset 0 0 .05em #fff;}
.pfx-fallen .pfx .z-fa-halo .z-fa-hl{clip-path: inset(-40% 50% -40% -40%); animation: fa-halo-bob 2.4s steps(48, end) var(--t0) infinite alternate, fa-halo-cut 2s 2s cubic-bezier(.4,0,.6,1) forwards;}
.pfx-fallen .pfx .z-fa-halo .z-fa-hr{clip-path: inset(-40% -40% -40% 50%); animation: fa-halo-bob 2.4s steps(48, end) var(--t0) infinite alternate, fa-gold-die 3.6s 2.35s ease-out forwards;}
.pfx-fallen .pfx .z-fa-halo .z-fa-hd{clip-path: inset(-40% -40% -40% 50%); border-color: #4c1d95; box-shadow: 0 0 .16em rgb(167 139 250 / .95), 0 0 .34em rgb(109 40 217 / .75), inset 0 0 .06em rgb(196 181 253 / .45); -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 34%, transparent 46%); mask-image: linear-gradient(180deg, #000 0%, #000 34%, transparent 46%); -webkit-mask-size: 100% 300%; mask-size: 100% 300%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-position: 0% 100%; mask-position: 0% 100%; animation: fa-halo-bob 2.4s steps(48, end) var(--t0) infinite alternate, fa-wipe 2.4s 2.35s ease-out forwards;}

/* The cut itself. */
.pfx-fallen .pfx .z-fa-slash{position: absolute; left: -1.4em; top: -.62em; width: 2.7em; height: .045em; transform-origin: 0 50%; background: linear-gradient(90deg, transparent, rgb(10 4 18 / .95) 12%, #f5f3ff 46%, #a78bfa 54%, rgb(10 4 18 / .95) 88%, transparent); filter: drop-shadow(0 0 .12em rgb(167 139 250 / .9)); opacity: 0; animation: fa-slash .55s 1.9s cubic-bezier(.3,.7,.2,1) both;}
.pfx-fallen .pfx .z-fa-flash{position: absolute; left: -1.2em; top: -1.2em; width: 2.4em; height: 2.4em; border-radius: 50%; background: radial-gradient(circle, rgb(245 243 255 / .8), rgb(139 92 246 / .35) 34%, transparent 62%); opacity: 0; animation: fa-flash .7s 2s ease-out both;}

@keyframes fa-open{from{transform: rotate(calc(var(--a) * .2 - 30deg)) scale(.1); opacity: 0}}
@keyframes fa-breathe{from{transform: rotate(0deg)} to{transform: rotate(-4deg)}}
@keyframes fa-beam{0%{opacity:0; transform:scaleX(0)} 14%{opacity:1; transform:scaleX(1.15)} 24%{opacity:1; transform:scaleX(1)} 62%{opacity:1; transform:scaleX(1)} 100%{opacity:0; transform:scaleX(.2)}}
@keyframes fa-halo{from{opacity:0; transform:translateY(-.6em) scale(.3)}}
@keyframes fa-halo-bob{from{transform:translateY(0)} to{transform:translateY(-.05em)}}
@keyframes fa-halo-cut{0%{opacity:1} 62%{opacity:1} 100%{transform:translate(-.05em,.8em) rotate(-32deg); opacity:0}}
@keyframes fa-glow{0%{opacity:0} 22%{opacity:1} 32%{opacity:1} 100%{opacity:.1}}
@keyframes fa-fade-in{from{opacity:0} to{opacity:1}}
@keyframes fa-gold-die{to{opacity:0}}
@keyframes fa-gold{0%{opacity:0} 20%{opacity:1} 38%{opacity:1} 100%{opacity:.04}}
@keyframes fa-dark{0%{opacity:0} 30%{opacity:0} 100%{opacity:1}}
@keyframes fa-rays{0%{opacity:0} 12%{opacity:1} 36%{opacity:1} 100%{opacity:0}}
@keyframes fa-goldfall{0%{opacity:0} 10%{opacity:1} 34%{opacity:1} 96%{opacity:0} 100%{opacity:0}}
@keyframes fa-sky{from{opacity:0} to{opacity:1}}
@keyframes fa-rise{0%{opacity:0} 22%{opacity:1} 88%{opacity:1} 100%{opacity:.85}}
@keyframes fa-sever{0%{transform: scaleX(-1) translate(0,0) rotate(0); opacity:1} 18%{transform: scaleX(-1) translate(.02em,-.05em) rotate(-5deg); opacity:1} 70%{opacity:1} 100%{transform: scaleX(-1) translate(.2em,1.7em) rotate(34deg); opacity:0}}
@keyframes fa-doom{0%{filter: brightness(1)} 55%{filter: brightness(.45)} 100%{filter: brightness(.08)}}
@keyframes fa-wipe{from{-webkit-mask-position: 0% 100%; mask-position: 0% 100%} to{-webkit-mask-position: 0% 0%; mask-position: 0% 0%}}
@keyframes fa-slash{0%{opacity:0; transform:scaleX(.05) rotate(-24deg)} 16%{opacity:1; transform:scaleX(1) rotate(-24deg)} 40%{opacity:1; transform:scaleX(1) rotate(-24deg)} 100%{opacity:0; transform:scaleX(1.04) rotate(-24deg)}}
@keyframes fa-flash{0%{opacity:0} 18%{opacity:.9} 100%{opacity:0}}
@keyframes kfallen-cloud{from{transform:translate3d(-4%,0,0) scale(1)} to{transform:translate3d(6%,-3%,0) scale(1.08)}}
`
};
