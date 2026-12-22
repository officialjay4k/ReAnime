<script lang="ts">
	import { xmas } from '$lib/stores/xmas.svelte';
	import { prepareTextures } from '$lib/xmas-textures';

	let size = $state({ w: 1440, h: 900 });
	let ice = $state('');
	let frost = $state('');

	$effect(() => {
		const on = () => (size = { w: innerWidth, h: innerHeight });
		on();
		addEventListener('resize', on);
		return () => removeEventListener('resize', on);
	});

	// Both sheets are drawn once per viewport size and encoded off the main thread,
	// so switching the look never blocks the frame that starts the animation. The
	// first switch warms the cache while the page is idle.
	$effect(() => {
		const w = size.w;
		const h = size.h;
		let live = true;
		const load = () => {
			void prepareTextures(w, h).then((t) => {
				if (!live) return;
				ice = t.ice;
				frost = t.frost;
			});
		};
		if (xmas.phase) {
			load();
			return () => {
				live = false;
			};
		}
		const idle = (window as any).requestIdleCallback as
			((cb: () => void, o?: { timeout: number }) => number) | undefined;
		if (idle) idle(load, { timeout: 1200 });
		else setTimeout(load, 200);
		return () => {
			live = false;
		};
	});

	const rand = (seed: number) => {
		let s = seed >>> 0;
		return () => {
			s = (s * 1664525 + 1013904223) >>> 0;
			return s / 4294967296;
		};
	};

	const gusts = $derived.by(() => {
		const r = rand(61);
		return Array.from({ length: 24 }, () => {
			const width = 90 + r() * 420;
			return {
				top: (r() * 100).toFixed(1),
				left: (-width - r() * 120).toFixed(1),
				width: width.toFixed(1),
				height: (1 + r() * 8).toFixed(1),
				opacity: (0.5 + r() * 0.45).toFixed(2),
				d: Math.round(820 + r() * 480),
				t: Math.round(330 + r() * 300)
			};
		});
	});

	/** The sheet breaks into 46 irregular panes: one Voronoi cell per seed, each
	 *  clipped out of the viewport, so the shards tile the screen exactly once. */
	const SHARDS = 46;

	type Pt = { x: number; y: number };

	/** Keep the half of a convex polygon that is nearer `seed` than `other`. */
	const clipCell = (poly: Pt[], seed: Pt, other: Pt): Pt[] => {
		const nx = other.x - seed.x;
		const ny = other.y - seed.y;
		const limit = (other.x * other.x + other.y * other.y - seed.x * seed.x - seed.y * seed.y) / 2;
		const inside = (p: Pt) => nx * p.x + ny * p.y <= limit;
		const out: Pt[] = [];
		for (let i = 0; i < poly.length; i++) {
			const a = poly[i];
			const b = poly[(i + 1) % poly.length];
			const aIn = inside(a);
			const bIn = inside(b);
			if (aIn) out.push(a);
			if (aIn !== bIn) {
				const da = nx * a.x + ny * a.y - limit;
				const db = nx * b.x + ny * b.y - limit;
				const t = da / (da - db);
				out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
			}
		}
		return out;
	};

	const shards = $derived.by(() => {
		const r = rand(97);
		const w = size.w;
		const h = size.h;
		const seeds: Pt[] = Array.from({ length: SHARDS }, () => ({ x: r() * w, y: r() * h }));
		const frame: Pt[] = [
			{ x: 0, y: 0 },
			{ x: w, y: 0 },
			{ x: w, y: h },
			{ x: 0, y: h }
		];
		const list: {
			left: number;
			top: number;
			width: number;
			height: number;
			poly: string;
			dx: number;
			dy: number;
			dz: number;
			rx: number;
			ry: number;
			rz: number;
			d: number;
			t: number;
			grad: string;
		}[] = [];
		for (const seed of seeds) {
			let cell = frame;
			for (const other of seeds) {
				if (other === seed) continue;
				cell = clipCell(cell, seed, other);
				if (cell.length < 3) break;
			}
			if (cell.length < 3) continue;
			const xs = cell.map((p) => p.x);
			const ys = cell.map((p) => p.y);
			const minX = Math.min(...xs);
			const minY = Math.min(...ys);
			const maxX = Math.max(...xs);
			const maxY = Math.max(...ys);
			const local = cell
				.map((p) => `${(p.x - minX).toFixed(1)}px ${(p.y - minY).toFixed(1)}px`)
				.join(', ');
			const ang = Math.round(r() * 360);
			list.push({
				left: minX,
				top: minY,
				width: maxX - minX,
				height: maxY - minY,
				poly: local,
				dx: (r() - 0.5) * 320,
				dy: (r() - 0.3) * 420,
				dz: 180 + r() * 320,
				rx: (r() - 0.5) * 220,
				ry: (r() - 0.5) * 220,
				rz: (r() - 0.5) * 90,
				d: Math.round(r() * 90),
				t: Math.round(780 + r() * 620),
				grad: `linear-gradient(${ang}deg, rgba(255,255,255,${(0.25 + r() * 0.3).toFixed(2)}), rgba(70,130,195,${(0.14 + r() * 0.2).toFixed(2)}))`
			});
		}
		return list;
	});

	const cracks = $derived.by(() => {
		const r = rand(23);
		return Array.from({ length: 7 }, () => {
			let x = 0;
			let y = 0;
			let a = r() * Math.PI * 2;
			const seg = [[0, 0]];
			for (let i = 0; i < 6; i++) {
				const len = 40 + r() * 70;
				x += Math.cos(a) * len;
				y += Math.sin(a) * len;
				seg.push([x, y]);
				a += (r() - 0.5) * 0.9;
			}
			return seg.map(([px, py]) => `${px.toFixed(0)},${py.toFixed(0)}`).join(' ');
		});
	});

	const ICE_FALLBACK =
		'linear-gradient(135deg, #dcefff 0%, #a8d2f7 38%, #8ec2ee 62%, #cfe7ff 100%)';
	const FROST_FALLBACK =
		'radial-gradient(120% 90% at 50% 0%, #ffffffcc 0%, #dceeffaa 35%, #b7d9ff66 62%, transparent 82%)';
	const iceCss = $derived(ice ? `url('${ice}')` : ICE_FALLBACK);
	const frostCss = $derived(frost ? `url('${frost}')` : FROST_FALLBACK);

	const letters = 'MERRY CHRISTMAS'.split('');
	const cx = $derived(size.w / 2);
	const cy = $derived(size.h / 2);
	const ox = $derived(xmas.origin?.x ?? size.w - 80);
	const oy = $derived(xmas.origin?.y ?? 60);
</script>

{#if xmas.phase}
	<aside
		aria-hidden="true"
		class="xo c-7l82dr xo-run"
		class:xo-clip-near={xmas.phase === 'freeze'}
		class:xo-clip-on={xmas.phase === 'freeze'}
		style="--xo-hold: 550ms; --xo-late: 530ms; --xo-slow: 1500ms; --xo-w: {size.w}px; --xo-h: {size.h}px; --xo-cx: {cx}px; --xo-cy: {cy}px; --xo-ox: {ox}px; --xo-oy: {oy}px; --xo-ice: {iceCss}; --xo-frost: {frostCss};"
	>
		<div class="xo-base c-7l82dr"></div>
		<div class="xo-wash c-7l82dr"></div>
		<i class="xo-ring c-7l82dr"></i>
		<i class="xo-ring xo-ring-b c-7l82dr"></i>
		<div class="xo-creep c-7l82dr">
			<i
				class="xo-band c-7l82dr"
				style="mask-image: radial-gradient(72% 72%, transparent 73%, #000 87%); --k: 0;"
			></i>
			<i
				class="xo-band c-7l82dr"
				style="mask-image: radial-gradient(72% 72%, transparent 39%, #000 53%, #000 73%, transparent 87%); --k: 1;"
			></i>
			<i
				class="xo-band c-7l82dr"
				style="mask-image: radial-gradient(72% 72%, #000 0px, #000 39%, transparent 53%); --k: 2;"
			></i>
		</div>
		<div class="xo-gust c-7l82dr">
			{#each gusts as g}
				<i
					class="c-7l82dr"
					style="top: {g.top}%; left: {g.left}px; width: {g.width}px; height: {g.height}px; opacity: {g.opacity}; --d: {g.d}ms; --t: {g.t}ms;"
				></i>
			{/each}
		</div>
		<div class="xo-cracks c-7l82dr">
			<div class="xo-cracks-grow c-7l82dr">
				<svg
					width="100%"
					height="100%"
					viewBox="{-size.w / 2} {-size.h / 2} {size.w} {size.h}"
					aria-hidden="true"
				>
					{#each cracks as pts}
						<polyline points={pts} fill="none" stroke="rgba(255,255,255,.85)" stroke-width="2"
						></polyline>
					{/each}
				</svg>
			</div>
		</div>
		<i class="xo-cover c-7l82dr"></i>
		<div class="xo-mark c-7l82dr">
			<div class="xo-mark-in c-7l82dr">
				<svg
					class="xo-crystal c-7l82dr"
					width="150"
					height="150"
					viewBox="0 0 100 100"
					fill="none"
					stroke="#ffffff"
					stroke-width="2.6"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M50 8v84"></path>
					<path d="M50 24 36 34M50 24l14 10M50 76 36 66M50 76l14-10"></path>
					<path d="M14 30 86 70"></path>
					<path d="M86 30 14 70"></path>
					<path d="M50 34 42 42M50 34l8 8M50 66 42 58M50 66l8-8"></path>
				</svg>
				<p class="xo-caption c-7l82dr">
					{#each letters as ch, i}
						<span class="c-7l82dr" style="--i: {i};">{ch === ' ' ? '\u00a0' : ch}</span>
					{/each}
				</p>
			</div>
		</div>
		<div class="xo-shake c-7l82dr">
			<div class="xo-sheet c-7l82dr">
				{#each shards as s}
					<div
						class="xo-shard c-7l82dr"
						style="left: {s.left}px; top: {s.top}px; width: {s.width}px; height: {s.height}px; --dx: {s.dx}px; --dy: {s.dy}px; --dz: {s.dz}px; --rx: {s.rx}deg; --ry: {s.ry}deg; --rz: {s.rz}deg; --d: {s.d}ms; --t: {s.t}ms;"
					>
						<div
							class="xo-ice c-7l82dr"
							style="clip-path: polygon({s.poly}); background-position: -{s.left}px -{s.top}px;"
						>
							<i class="c-7l82dr" style="background: {s.grad};"></i>
							<svg
								class="c-7l82dr"
								viewBox="0 0 {s.width} {s.height}"
								width={s.width}
								height={s.height}
								aria-hidden="true"
							>
								<polygon
									points={s.poly.replace(/px/g, '')}
									fill="none"
									stroke="#ffffff"
									stroke-opacity="0.85"
									stroke-width="3.5"
									stroke-linejoin="round"
								></polygon>
							</svg>
						</div>
					</div>
				{/each}
			</div>
		</div>
		<i class="xo-dim c-7l82dr"></i>
		<i class="xo-whoosh c-7l82dr"></i>
		<div class="xo-slivers c-7l82dr">
			{#each [0, 1, 2, 3, 4, 5] as i}
				<i
					class="c-7l82dr"
					style="left: {i * 60 - 180}px; top: {i * 40 -
						100}px; width: 240px; height: 1.4px; --d: {i * 40}ms; transform: rotate({i * 31}deg);"
				></i>
			{/each}
		</div>
		<i class="xo-streak c-7l82dr"></i>
		<i class="xo-flash c-7l82dr"></i>
		<div class="xo-glints c-7l82dr">
			{#each [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as i}
				<i
					class="c-7l82dr"
					class:xo-dot={i % 3 === 0}
					style="left: {((i * 137) % 900) - 450}px; top: {((i * 211) % 600) - 300}px; width: {10 +
						(i % 4) * 6}px; height: {10 + (i % 4) * 6}px; --d: {i * 30}ms; --t: {420 + i * 60}ms;"
				></i>
			{/each}
		</div>
	</aside>
{/if}

<style>
	/* The reference fills its sheet with a runtime bitmap over a plain ice-blue
	   base. The base is opaque and always on, so a slow bitmap or a dropped
	   canvas can never leave the page showing through the shards. */
	/* The sheet breaks into 46 animated panes; a layer hint keeps them off the
	   main thread while the rest of the page is being repainted underneath. */
	.xo-shard {
		will-change: transform, opacity;
		backface-visibility: hidden;
	}

	.xo-base {
		inset: 0;
		background-color: #4f96dc;
		background-image: var(--xo-ice);
		background-repeat: no-repeat;
		background-size: var(--xo-w) var(--xo-h);
		box-shadow: inset 0 0 240px 70px rgb(150 205 255 / 0.45);
	}
</style>
