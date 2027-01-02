<script lang="ts">
	import { onDestroy } from 'svelte';
	import { xmas } from '$lib/stores/xmas.svelte';
	import { tiltTransform } from '$lib/stats-tilt';

	export type StatsCardMetrics = {
		grind: number;
		binge: number;
		streak: number;
		social: number;
		support: number;
	};

	let {
		open = $bindable(false),
		username,
		level,
		metrics,
		memberSince = ''
	}: {
		open?: boolean;
		username: string;
		level: number;
		metrics: StatsCardMetrics;
		memberSince?: string;
	} = $props();

	let flipped = $state(false);
	let tiltX = $state(0);
	let tiltY = $state(0);
	let tilting = $state(false);
	let over = $state(false);
	let glareX = $state(50);
	let glareY = $state(35);

	const transform = $derived(tiltTransform(flipped, tiltY, tiltX));
	const glare = $derived(`--gx: ${glareX}%; --gy: ${glareY}%; opacity: ${over ? 1 : 0}`);

	/** The shared tilt carries the reference's own 18deg / 2.5deg split and its
	 *  lean toward the pointer, so the card is fed the normalised offset only. */
	function onTilt(e: PointerEvent) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const dx = (e.clientX - r.left) / r.width - 0.5;
		const dy = (e.clientY - r.top) / r.height - 0.5;
		tiltY = dx;
		tiltX = dy;
		glareX = Math.round((dx + 0.5) * 1000) / 10;
		glareY = Math.round((dy + 0.5) * 1000) / 10;
		tilting = true;
		over = true;
	}

	function resetTilt() {
		tiltY = 0;
		tiltX = 0;
		tilting = false;
		over = false;
		glareX = 50;
		glareY = 35;
	}

	/** The reference prints a six-digit report number on the back of the card. */
	const serial = $derived(
		String(
			100000 + [...username.toUpperCase()].reduce((h, c) => (h * 33 + c.charCodeAt(0)) % 900000, 17)
		)
	);

	/** A closed card comes back front side up, the way a physical card would. */
	$effect(() => {
		if (!open) flipped = false;
	});

	const axes = [
		{ key: 'grind', label: 'GRIND', angle: -162 },
		{ key: 'binge', label: 'BINGE', angle: -90 },
		{ key: 'streak', label: 'STREAK', angle: -18 },
		{ key: 'social', label: 'SOCIAL', angle: 54 },
		{ key: 'support', label: 'SUPPORT', angle: 126 }
	] as const;

	const full = { grind: 1000, binge: 100, streak: 60, social: 25, support: 5000 } as const;
	const fillOf = (key: keyof StatsCardMetrics) =>
		Math.min(1, 0.12 + 0.88 * (Math.log1p(Math.max(0, metrics[key])) / Math.log1p(full[key])));
	const hasData = $derived(axes.some((a) => metrics[a.key] > 0));
	const point = (angle: number, ratio: number) => {
		const rad = (angle * Math.PI) / 180;
		return [150 + Math.cos(rad) * R * ratio, 150 + Math.sin(rad) * R * ratio];
	};
	const R = 100;
	// The rings must walk the circle in angle order; the label list is ordered for
	// reading, and joining it as-is would draw a bow tie instead of a pentagon.
	const ordered = [...axes].sort((a, b) => a.angle - b.angle);
	const ring = (ratio: number) => ordered.map((a) => point(a.angle, ratio).join(',')).join(' ');
	const shape = $derived(axes.map((a) => point(a.angle, fillOf(a.key)).join(',')).join(' '));
	const labels = $derived(
		axes.map((a) => {
			const rad = (a.angle * Math.PI) / 180;
			return {
				...a,
				value: metrics[a.key],
				x: 150 + Math.cos(rad) * 128,
				y: 150 + Math.sin(rad) * 128
			};
		})
	);

	function close() {
		open = false;
	}
	// The reference exports the card as <username>_stats.png. We redraw it on a
	// canvas instead of rasterising the DOM, so the export needs no extra library.
	function exportPng() {
		const S = 2;
		const W = 360 * S;
		const H = 508 * S;
		const canvas = document.createElement('canvas');
		canvas.width = W;
		canvas.height = H;
		const g = canvas.getContext('2d');
		if (!g) return;
		const accent =
			getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#a3e635';
		const mono = 'ui-monospace, SFMono-Regular, Menlo, monospace';
		const sans = 'Inter, system-ui, sans-serif';
		g.scale(S, S);
		g.fillStyle = '#0a0b0a';
		g.fillRect(0, 0, 360, 508);
		g.strokeStyle = 'rgba(255,255,255,0.08)';
		g.lineWidth = 1;
		g.strokeRect(0.5, 0.5, 359, 507);

		g.strokeStyle = accent;
		g.globalAlpha = 0.35;
		g.beginPath();
		g.arc(360 - 40, -50, 130, 0, Math.PI * 2);
		g.stroke();
		g.globalAlpha = 1;

		g.fillStyle = accent;
		g.fillRect(30, 32, 3, 14);
		g.fillStyle = '#fff';
		g.font = `700 15px ${sans}`;
		g.fillText('PROFILE STATS', 42, 44);

		g.fillStyle = accent;
		g.font = `700 11px ${mono}`;
		g.fillText(`LVL ${level}`, 296, 44);

		g.fillStyle = '#8b929e';
		g.font = `600 9px ${mono}`;
		g.fillText(`USR_ID // @${username.toUpperCase()}`, 30, 68);

		g.fillStyle = accent;
		for (let i = 0; i < 3; i++) g.fillRect(30 + i * 14, 82, 10, 2);

		const cx = 180;
		const cy = 300;
		const r = 92;
		const pt = (angle: number, ratio: number) => {
			const rad = (angle * Math.PI) / 180;
			return [cx + Math.cos(rad) * r * ratio, cy + Math.sin(rad) * r * ratio];
		};
		for (const ring of [0.25, 0.5, 0.75, 1]) {
			g.beginPath();
			axes.forEach((a, i) => {
				const [x, y] = pt(a.angle, ring);
				i ? g.lineTo(x, y) : g.moveTo(x, y);
			});
			g.closePath();
			g.strokeStyle = 'rgba(255,255,255,0.10)';
			g.stroke();
		}
		for (const a of axes) {
			const [x, y] = pt(a.angle, 1);
			g.beginPath();
			g.moveTo(cx, cy);
			g.lineTo(x, y);
			g.strokeStyle = 'rgba(255,255,255,0.10)';
			g.stroke();
		}
		if (hasData) {
			g.beginPath();
			axes.forEach((a, i) => {
				const [x, y] = pt(a.angle, fillOf(a.key));
				i ? g.lineTo(x, y) : g.moveTo(x, y);
			});
			g.closePath();
			g.strokeStyle = accent;
			g.lineWidth = 2;
			g.stroke();
			g.lineWidth = 1;
		}
		g.fillStyle = accent;
		g.beginPath();
		g.arc(cx, cy, 2.4, 0, Math.PI * 2);
		g.fill();

		g.font = `600 8px ${mono}`;
		for (const a of axes) {
			const [lx, ly] = pt(a.angle, 1.22);
			g.fillStyle = '#9ca3af';
			g.textAlign = lx < cx - 10 ? 'right' : lx > cx + 10 ? 'left' : 'center';
			g.fillText(`// ${a.label}`, lx, ly);
			g.fillStyle = '#d1d5db';
			g.fillText(`T: ${metrics[a.key]}`, lx, ly + 12);
		}
		g.textAlign = 'left';

		g.fillStyle = '#fff';
		g.font = `800 13px ${sans}`;
		g.fillText('CloudHub', 30, 452);
		g.fillStyle = '#8b929e';
		g.font = `600 7px ${mono}`;
		g.textAlign = 'right';
		g.fillText('DATA_LINK_SECURE', 330, 444);
		g.fillText('SYS.REPORT', 330, 454);
		g.textAlign = 'left';

		canvas.toBlob((blob) => {
			if (!blob) return;
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `${username}_stats.png`;
			a.click();
			URL.revokeObjectURL(url);
		}, 'image/png');
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') close();
	}
	$effect(() => {
		if (typeof document === 'undefined') return;
		if (open) document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	});
	onDestroy(() => {
		if (typeof document !== 'undefined') document.removeEventListener('keydown', onKey);
	});
</script>

{#if open}
	<div
		class="sc-backdrop"
		role="presentation"
		onclick={(e) => e.target === e.currentTarget && close()}
	>
		<div class="sc-modal" role="dialog" aria-modal="true" aria-labelledby="sc-title">
			<div
				class="sc-wrap"
				role="presentation"
				onpointermove={onTilt}
				onpointerleave={resetTilt}
				onpointercancel={resetTilt}
			>
				<div
					class="sc-card"
					class:is-flipped={flipped}
					class:is-tilting={tilting}
					style="transform: {transform}"
				>
					<div class="sc-face sc-front">
						<span class="sc-top-edge" aria-hidden="true"></span>
						<span class="sc-arc" aria-hidden="true"></span>
						<span class="sc-dots" aria-hidden="true"></span>
						<header class="sc-head">
							<div class="sc-head-l">
								<i aria-hidden="true"></i>
								<h2 id="sc-title">Profile Stats</h2>
							</div>
							<span class="sc-tag sc-tag-lvl"><b>LVL</b>{level}</span>
						</header>
						<p class="sc-id">USR_ID // @{username}</p>
						<div class="sc-rule" aria-hidden="true">
							<span></span><span></span><span></span><span></span>
						</div>

						<div class="sc-radar">
							<svg viewBox="0 0 300 300" role="img" aria-label="Player stats radar">
								<circle class="sc-orbit" cx="150" cy="150" r="115" />
								<circle class="sc-orbit sc-orbit-wide" cx="150" cy="150" r="120" />
								{#each [{ r: 0.25, fill: false }, { r: 0.5, fill: false }, { r: 0.75, fill: false }, { r: 1, fill: true }] as ringSpec}
									<polygon
										class="sc-web"
										class:sc-web-outer={ringSpec.fill}
										points={ring(ringSpec.r)}
									/>
								{/each}
								{#each axes as a}
									<line
										class="sc-spoke"
										x1="150"
										y1="150"
										x2={point(a.angle, 1)[0]}
										y2={point(a.angle, 1)[1]}
									/>
									<path
										class="sc-tick"
										d={`M ${point(a.angle, 1)[0] - 3} ${point(a.angle, 1)[1]} L ${point(a.angle, 1)[0] + 3} ${point(a.angle, 1)[1]} M ${point(a.angle, 1)[0]} ${point(a.angle, 1)[1] - 3} L ${point(a.angle, 1)[0]} ${point(a.angle, 1)[1] + 3}`}
									/>
								{/each}
								{#if hasData}
									<polygon class="sc-data" points={shape} />
								{/if}
								<path class="sc-core-cross" d="M 146 150 L 154 150 M 150 146 L 150 154" />
								<circle class="sc-core" cx="150" cy="150" r="2.5" />
							</svg>
							{#each labels as l}
								<div class="sc-label" style="left: {l.x}px; top: {l.y}px">
									<div class="sc-label-name"><b>//</b>{l.label}</div>
									<span class="sc-tag sc-tag-chip"><b>T-</b>{l.value}</span>
								</div>
							{/each}
						</div>

						<div class="sc-foot">
							<img
								class="sc-logo"
								src={xmas.enabled ? '/logo-xmas-480-c.png' : '/logo-480-c.png'}
								alt="Re:ANIME Logo"
							/>
							<div class="sc-foot-meta">
								<span>Data_Link_Secure</span>
								<b>SYS.REPORT</b>
							</div>
						</div>
						<span class="sc-glare" aria-hidden="true" style={glare}></span>
					</div>

					<div class="sc-face sc-back" aria-hidden={!flipped}>
						<span class="sc-top-edge" aria-hidden="true"></span>
						<span class="sc-arc" aria-hidden="true"></span>
						<span class="sc-dots" aria-hidden="true"></span>
						<div class="sc-back-body">
							<img
								class="sc-back-logo"
								src={xmas.enabled ? '/logo-xmas-480-c.png' : '/logo-480-c.png'}
								alt="Re:ANIME Logo"
							/>
							<div class="sc-rule sc-rule-center" aria-hidden="true">
								<span></span><span></span><span></span>
							</div>
							<span class="sc-tag sc-tag-serial"><b>NO.</b>{serial}</span>
							{#if memberSince}<p class="sc-since">Member_Since // {memberSince}</p>{/if}
						</div>
						<div class="sc-foot sc-foot-abs">
							<span class="sc-foot-sys">SYS.REPORT</span>
							<span class="sc-foot-user">@{username}</span>
						</div>
						<span class="sc-glare" aria-hidden="true" style={glare}></span>
					</div>
				</div>
			</div>
			<div class="sc-tools">
				<button
					type="button"
					class="sc-btn"
					aria-label="Download Image"
					title="Download Image"
					onclick={exportPng}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"
						><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path
							d="m7 10 5 5 5-5"
						/></svg
					>
				</button>
				<button
					type="button"
					class="sc-btn"
					aria-label="Flip card"
					title="Flip card"
					aria-pressed={flipped}
					onclick={() => (flipped = !flipped)}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"
						><path d="M8 3 4 7l4 4" /><path d="M4 7h16" /><path d="m16 21 4-4-4-4" /><path
							d="M20 17H4"
						/></svg
					>
				</button>
				<button type="button" class="sc-btn" aria-label="Close" title="Close" onclick={close}>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg
					>
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.sc-backdrop {
		position: fixed;
		inset: 0;
		z-index: 10200;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 16px;
		padding: 16px;
		background: rgb(6 7 10 / 0.95);
	}
	.sc-modal {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
	}
	/* The reference's tilt-wrap runs matrix(0.95) -> none on open, with the scrim
	 * fading behind it. The scale lives on .sc-modal because .sc-card's transform is
	 * the tilt. */
	.sc-modal {
		animation: sc-pop 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	.sc-backdrop {
		animation: sc-fade 0.2s ease-out both;
	}
	@keyframes sc-pop {
		from {
			opacity: 0;
			transform: scale(0.95);
		}
	}
	@keyframes sc-fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sc-modal,
		.sc-backdrop {
			animation: none;
		}
	}
	.sc-wrap {
		position: relative;
		width: 100%;
		max-width: 360px;
		flex-shrink: 0;
		perspective: 1100px;
		touch-action: none;
		user-select: none;
	}
	.sc-card {
		position: relative;
		width: 100%;
		transform-style: preserve-3d;
		transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
		will-change: transform;
	}
	.sc-card.is-tilting {
		transition: none;
	}
	.sc-card.is-flipped {
		--sc-back-visible: 1;
	}
	.sc-face {
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		position: relative;
		overflow: hidden;
		padding: 32px;
		background: #000;
		border: 1px solid rgb(255 255 255 / 0.07);
		border-radius: 14px;
		box-shadow: 0 24px 60px rgb(0 0 0 / 0.8);
	}
	.sc-back {
		position: absolute;
		inset: 0;
		transform: rotateY(180deg);
		display: flex;
		flex-direction: column;
	}
	.sc-top-edge {
		position: absolute;
		top: -1px;
		left: 0;
		right: 0;
		height: 1px;
		z-index: 10;
		background: linear-gradient(
			90deg,
			transparent 0%,
			color-mix(in oklch, var(--primary) 55%, transparent) 20%,
			var(--primary) 50%,
			color-mix(in oklch, var(--primary) 55%, transparent) 80%,
			transparent 100%
		);
	}
	.sc-arc {
		position: absolute;
		top: -18px;
		right: -18px;
		width: 130px;
		height: 130px;
		z-index: 0;
		pointer-events: none;
		background:
			radial-gradient(circle at 100% 0%, transparent 20%, #000 70%),
			repeating-radial-gradient(
				circle at 100% 0%,
				transparent 0 12px,
				color-mix(in oklch, var(--primary) 32%, transparent) 12px 13px,
				transparent 13px 24px
			);
		opacity: 0.95;
	}
	.sc-dots {
		position: absolute;
		right: 0.55rem;
		bottom: 0.5rem;
		width: 42px;
		height: 26px;
		z-index: 0;
		pointer-events: none;
		background-image:
			linear-gradient(315deg, transparent 15%, #000 78%),
			radial-gradient(circle, rgb(255 255 255 / 0.45) 1px, transparent 1.5px);
		background-size:
			100% 100%,
			7px 7px;
		opacity: 0.8;
	}
	.sc-back .sc-arc {
		right: auto;
		left: -18px;
		background:
			radial-gradient(circle at 0% 0%, transparent 20%, #000 70%),
			repeating-radial-gradient(
				circle at 0% 0%,
				transparent 0 12px,
				color-mix(in oklch, var(--primary) 32%, transparent) 12px 13px,
				transparent 13px 24px
			);
	}
	.sc-back .sc-dots {
		right: auto;
		left: 0.55rem;
		background-image:
			linear-gradient(45deg, transparent 15%, #000 78%),
			radial-gradient(circle, rgb(255 255 255 / 0.45) 1px, transparent 1.5px);
	}
	.sc-glare {
		position: absolute;
		inset: 0;
		z-index: 30;
		pointer-events: none;
		border-radius: inherit;
		background:
			radial-gradient(
				circle at var(--gx, 50%) var(--gy, 35%),
				rgb(255 255 255 / 0.13),
				transparent 55%
			),
			linear-gradient(
				115deg,
				transparent calc(var(--gx, 50%) - 18%),
				color-mix(in oklch, var(--primary) 10%, transparent) var(--gx, 50%),
				transparent calc(var(--gx, 50%) + 18%)
			);
		mix-blend-mode: screen;
		transition: opacity 0.3s;
	}
	.sc-head {
		position: relative;
		z-index: 10;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin: 4px 0 4px;
	}
	.sc-head-l {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.sc-head-l i {
		display: block;
		width: 3px;
		height: 14px;
		background: var(--primary);
		transform: skewX(-8deg);
	}
	.sc-head h2 {
		margin: 0;
		font-size: 12px;
		font-weight: 900;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		color: #fff;
	}
	.sc-id {
		position: relative;
		z-index: 10;
		margin: 0;
		padding-left: 12px;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #8b929e;
	}
	.sc-rule {
		position: relative;
		z-index: 10;
		display: flex;
		align-items: flex-start;
		gap: 2px;
		height: 2px;
		margin: 12px 0 32px;
	}
	.sc-rule span {
		display: block;
		height: 2px;
		background: var(--primary);
		transform: skewX(-8deg);
	}
	.sc-rule span:nth-child(1) {
		width: 34px;
	}
	.sc-rule span:nth-child(2) {
		width: 8px;
		opacity: 0.8;
	}
	.sc-rule span:nth-child(3) {
		width: 4px;
		opacity: 0.5;
	}
	.sc-rule span:nth-child(4) {
		width: 2px;
		opacity: 0.25;
	}
	.sc-rule-center {
		justify-content: center;
		margin: 20px 0 24px;
	}
	.sc-rule-center span:nth-child(4) {
		display: none;
	}
	.sc-radar {
		position: relative;
		z-index: 10;
		width: 300px;
		height: 300px;
		margin: 0 auto;
	}
	.sc-radar svg {
		width: 300px;
		height: 300px;
		pointer-events: none;
	}
	.sc-orbit {
		fill: none;
		stroke: rgb(255 255 255 / 0.03);
		stroke-width: 1;
		stroke-dasharray: 2 6;
	}
	.sc-orbit-wide {
		stroke: rgb(255 255 255 / 0.02);
		stroke-width: 4;
		stroke-dasharray: 8 16;
	}
	.sc-web {
		fill: none;
		stroke: rgb(255 255 255 / 0.12);
		stroke-width: 1;
	}
	.sc-web-outer {
		fill: rgb(255 255 255 / 0.04);
		stroke: rgb(255 255 255 / 0.25);
	}
	.sc-spoke {
		stroke: rgb(255 255 255 / 0.12);
		stroke-width: 1;
	}
	.sc-tick {
		stroke: rgb(255 255 255 / 0.3);
		stroke-width: 1;
	}
	.sc-data {
		fill: color-mix(in oklch, var(--primary) 15%, transparent);
		stroke: var(--primary);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.sc-core-cross {
		stroke: var(--primary);
		stroke-width: 1;
		opacity: 0.5;
	}
	.sc-core {
		fill: #000;
		stroke: var(--primary);
		stroke-width: 1.5;
	}
	.sc-label {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 128px;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}
	.sc-label-name {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-bottom: 6px;
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #8b929e;
		white-space: nowrap;
	}
	.sc-label-name b {
		font-size: 8px;
		color: var(--primary);
		opacity: 0.8;
	}
	.sc-tag {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 2px;
		padding: 0.15rem 0.6rem;
		clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);
		background: rgb(255 255 255 / 0.05);
		font-size: 12px;
		font-weight: 800;
		letter-spacing: 0.05em;
		color: #fff;
	}
	.sc-tag b {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 8.5px;
		font-weight: 500;
		opacity: 0.4;
	}
	.sc-tag-lvl {
		background: var(--primary);
		color: #000;
		padding: 0.15rem 0.4rem;
		gap: 4px;
	}
	.sc-tag-lvl b {
		font-size: 8px;
		font-weight: 700;
		opacity: 0.8;
	}
	.sc-tag-lvl {
		font-size: 10px;
		font-weight: 900;
	}
	.sc-tag-chip {
		font-size: 10px;
	}
	.sc-foot {
		position: relative;
		z-index: 10;
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		margin-top: 24px;
		pointer-events: none;
	}
	.sc-logo {
		height: 28px;
		width: auto;
		opacity: 0.8;
		object-fit: contain;
		object-position: left;
	}
	.sc-foot-meta {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		text-align: right;
		margin-bottom: 4px;
	}
	.sc-foot-meta span {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 6.5px;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		color: rgb(139 146 158 / 0.7);
	}
	.sc-foot-meta b {
		margin-top: 2px;
		font-size: 8px;
		font-weight: 900;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: rgb(255 255 255 / 0.5);
	}
	.sc-back-body {
		position: relative;
		z-index: 10;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}
	.sc-back-logo {
		height: 48px;
		width: auto;
	}
	.sc-since {
		margin: 12px 0 0;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #8b929e;
	}
	.sc-tag-serial {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 12px;
		letter-spacing: 0.05em;
	}
	.sc-foot-abs {
		position: absolute;
		left: 32px;
		right: 32px;
		bottom: 32px;
		margin-top: 0;
	}
	.sc-foot-sys {
		font-size: 8px;
		font-weight: 900;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: rgb(255 255 255 / 0.5);
	}
	.sc-foot-user {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #8b929e;
	}
	.sc-tools {
		display: flex;
		flex-direction: row;
		gap: 12px;
	}
	.sc-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.03);
		border: 1px solid rgb(255 255 255 / 0.07);
		color: #a1a1aa;
		cursor: pointer;
		box-shadow:
			0 20px 25px -5px rgb(0 0 0 / 0.1),
			0 8px 10px -6px rgb(0 0 0 / 0.1);
	}
	.sc-btn:hover:not(:disabled) {
		background: rgb(255 255 255 / 0.07);
		border-color: rgb(255 255 255 / 0.12);
		color: #fff;
		transform: translateY(-1px);
	}
	.sc-btn:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.sc-btn svg {
		width: 18px;
		height: 18px;
	}
	@media (min-width: 640px) {
		.sc-backdrop {
			flex-direction: row;
		}
		.sc-modal {
			flex-direction: row;
			gap: 16px;
		}
		.sc-tools {
			flex-direction: column;
		}
		.sc-btn {
			border-radius: 10px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sc-card {
			transition: none;
		}
	}
</style>
