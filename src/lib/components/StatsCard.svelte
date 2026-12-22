<script lang="ts">
	import { onDestroy } from 'svelte';

	export type StatsCardMetrics = {
		grind: number;
		yapper: number;
		support: number;
		binge: number;
		streak: number;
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
		{ key: 'yapper', label: 'YAPPER', angle: -162 },
		{ key: 'grind', label: 'GRIND', angle: -90 },
		{ key: 'support', label: 'SUPPORT', angle: -18 },
		{ key: 'binge', label: 'BINGE', angle: 126 },
		{ key: 'streak', label: 'STREAK', angle: 54 }
	] as const;

	const peak = $derived(Math.max(1, ...axes.map((a) => metrics[a.key])));
	const hasData = $derived(axes.some((a) => metrics[a.key] > 0));
	const point = (angle: number, ratio: number) => {
		const rad = (angle * Math.PI) / 180;
		return [150 + Math.cos(rad) * R * ratio, 150 + Math.sin(rad) * R * ratio];
	};
	const R = 86;
	// The rings must walk the circle in angle order; the label list is ordered for
	// reading, and joining it as-is would draw a bow tie instead of a pentagon.
	const ordered = [...axes].sort((a, b) => a.angle - b.angle);
	const ring = (ratio: number) => ordered.map((a) => point(a.angle, ratio).join(',')).join(' ');
	const shape = $derived(
		axes.map((a) => point(a.angle, Math.min(1, metrics[a.key] / peak)).join(',')).join(' ')
	);
	const chip = $derived(
		axes.map((a) => {
			const [x, y] = point(a.angle, 1.2);
			const anchor =
				a.angle === -90 ? 'middle' : Math.cos((a.angle * Math.PI) / 180) > 0 ? 'start' : 'end';
			const labelX = a.angle === -90 ? 150 : x + (anchor === 'start' ? 6 : -6);
			const labelY = y + (a.angle > 0 ? 6 : 0);
			const chipX = a.angle === -90 ? 133 : anchor === 'start' ? labelX : labelX - 34;
			return {
				...a,
				value: metrics[a.key],
				anchor,
				labelPos: [labelX, labelY] as [number, number],
				chipPos: [chipX, labelY + 8] as [number, number]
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
		const H = 500 * S;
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
		g.fillRect(0, 0, 360, 500);
		g.strokeStyle = 'rgba(255,255,255,0.08)';
		g.lineWidth = 1;
		g.strokeRect(0.5, 0.5, 359, 499);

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
				const [x, y] = pt(a.angle, Math.min(1, metrics[a.key] / peak));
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
		g.fillText('Re:ANIME', 30, 452);
		g.fillStyle = '#8b929e';
		g.font = `600 7px ${mono}`;
		g.textAlign = 'right';
		g.fillText('DATA_LINK: SECURE', 330, 444);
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
		<div class="sc-shell" role="dialog" aria-modal="true" aria-labelledby="sc-title">
			<div class="sc-stage">
				<div class="sc-card" class:is-flipped={flipped}>
					<div class="sc-face sc-front">
						<span class="sc-arc" aria-hidden="true"></span>
						<span class="sc-dots" aria-hidden="true"></span>
						<header class="sc-head">
							<h2 id="sc-title"><i></i>PROFILE STATS</h2>
							<span class="sc-level"><span class="sc-level-k">LVL</span> {level}</span>
						</header>
						<p class="sc-id">USR_ID // @{username.toUpperCase()}</p>
						<div class="sc-rule"></div>

						<div class="sc-radar-wrap">
							<svg
								class="sc-radar"
								viewBox="0 10 300 285"
								role="img"
								aria-label="Player stats radar"
							>
								{#each [0.25, 0.5, 0.75, 1] as r}
									<polygon points={ring(r)} class="sc-ring" />
								{/each}
								{#each axes as a}
									<line
										x1="150"
										y1="150"
										x2={point(a.angle, 1)[0]}
										y2={point(a.angle, 1)[1]}
										class="sc-spoke"
									/>
								{/each}
								{#if hasData}
									<polygon points={shape} class="sc-shape" />
								{/if}
								<circle cx="150" cy="150" r="2.4" class="sc-core" />
								{#each chip as c}
									<text
										x={c.labelPos[0]}
										y={c.labelPos[1]}
										text-anchor={c.anchor}
										class="sc-axis-label">// {c.label}</text
									>
									<rect
										x={c.chipPos[0]}
										y={c.chipPos[1]}
										width="34"
										height="16"
										rx="3"
										class="sc-chip-box"
									/>
									<text
										x={c.chipPos[0] + 17}
										y={c.chipPos[1] + 11.5}
										text-anchor="middle"
										class="sc-chip-text">T: {c.value}</text
									>
								{/each}
							</svg>
						</div>

						<footer class="sc-foot">
							<span class="sc-logo">Re<span>:</span>ANIME</span>
							<span class="sc-meta">DATA_LINK_SECURE<br /><em>SYS.REPORT</em></span>
						</footer>
					</div>

					<div class="sc-face sc-back" aria-hidden={!flipped}>
						<span class="sc-arc" aria-hidden="true"></span>
						<span class="sc-dots" aria-hidden="true"></span>
						<div class="sc-back-body">
							<span class="sc-back-logo">Re<span>:</span>ANIME</span>
							<span class="sc-back-rule" aria-hidden="true"></span>
							<span class="sc-back-serial"><i>NO</i> {serial}</span>
							{#if memberSince}<span class="sc-back-since">MEMBER SINCE // {memberSince}</span>{/if}
						</div>
						<footer class="sc-foot">
							<span class="sc-meta">SYS.REPORT</span>
							<span class="sc-meta">@{username.toUpperCase()}</span>
						</footer>
					</div>
				</div>
			</div>
			<div class="sc-tools">
				<button type="button" aria-label="Download stats card" onclick={exportPng}>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></svg
					>
				</button>
				<button
					type="button"
					aria-label="Flip stats card"
					aria-pressed={flipped}
					onclick={() => (flipped = !flipped)}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><path d="M4 9h9a5 5 0 1 1-5 5M4 9l4-4M4 9l4 4" /></svg
					>
				</button>
				<button type="button" aria-label="Close stats card" onclick={close}>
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
		display: grid;
		place-items: center;
		background: rgb(0 0 0 / 0.72);
		backdrop-filter: blur(6px);
	}
	.sc-shell {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.sc-stage {
		perspective: 1600px;
	}
	.sc-card {
		position: relative;
		width: 360px;
		height: 500px;
		transform-style: preserve-3d;
		transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.sc-card.is-flipped {
		transform: rotateY(180deg);
	}
	.sc-face {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		padding: 30px 28px 22px;
		background: #0a0b0a;
		border: 1px solid rgb(255 255 255 / 0.08);
		border-radius: 10px;
		overflow: hidden;
		box-shadow: 0 30px 80px rgb(0 0 0 / 0.7);
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
	}
	.sc-back {
		transform: rotateY(180deg);
	}
	.sc-back-body {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
	}
	.sc-back-logo {
		font-size: 34px;
		font-weight: 900;
		font-style: italic;
		letter-spacing: -0.03em;
		color: #fff;
	}
	.sc-back-logo span {
		color: var(--primary);
	}
	.sc-back-rule {
		width: 46px;
		height: 2px;
		transform: skewX(-8deg);
		background: var(--primary);
	}
	.sc-back-serial {
		padding: 3px 9px;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.1em;
		color: #e5e7eb;
		background: #15161a;
		border: 1px solid rgb(255 255 255 / 0.1);
		border-radius: 3px;
	}
	.sc-back-serial i {
		margin-right: 4px;
		font-size: 9px;
		font-style: normal;
		color: #6b7280;
	}
	.sc-back-since {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 10px;
		letter-spacing: 0.14em;
		color: #9ca3af;
	}
	@media (prefers-reduced-motion: reduce) {
		.sc-card {
			transition: none;
		}
	}
	.sc-arc {
		position: absolute;
		top: -78px;
		right: -64px;
		width: 220px;
		height: 220px;
		border: 1px solid color-mix(in oklch, var(--primary) 40%, transparent);
		border-radius: 50%;
		opacity: 0.55;
		pointer-events: none;
	}
	.sc-arc::after {
		content: '';
		position: absolute;
		inset: 24px;
		border: 1px solid rgb(255 255 255 / 0.06);
		border-radius: 50%;
	}
	.sc-dots {
		position: absolute;
		right: 10px;
		bottom: 6px;
		width: 72px;
		height: 20px;
		background-image: radial-gradient(rgb(255 255 255 / 0.2) 1px, transparent 1px);
		background-size: 7px 7px;
		mask-image: linear-gradient(to left, #000 35%, transparent);
		pointer-events: none;
	}
	.sc-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.sc-head h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		font-weight: 800;
		letter-spacing: 0.1em;
		color: #fff;
	}
	.sc-head h2 i {
		width: 4px;
		height: 14px;
		background: var(--primary);
	}
	.sc-level {
		display: inline-block;
		padding: 2px 9px;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: #000;
		background: var(--primary);
		transform: skewX(-8deg);
	}
	.sc-level-k {
		font-size: 8px;
		font-weight: 700;
		opacity: 0.8;
		margin-right: 3px;
	}
	.sc-id {
		margin-top: 4px;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 10px;
		letter-spacing: 0.14em;
		color: #6b7280;
	}
	.sc-rule {
		position: relative;
		margin: 10px 0 6px;
		height: 1px;
		background: rgb(255 255 255 / 0.09);
	}
	.sc-rule::before,
	.sc-rule::after {
		content: '';
		position: absolute;
		top: -1px;
		height: 2px;
		transform: skewX(-8deg);
		background: var(--primary);
	}
	.sc-rule::before {
		left: 0;
		width: 34px;
	}
	.sc-rule::after {
		left: 36px;
		width: 8px;
	}
	.sc-radar-wrap {
		position: relative;
		margin: 8px 0 0;
	}
	.sc-radar {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}
	.sc-ring,
	.sc-spoke {
		fill: none;
		stroke: rgb(255 255 255 / 0.14);
		stroke-width: 0.9;
	}
	.sc-shape {
		fill: color-mix(in oklch, var(--primary) 18%, transparent);
		stroke: var(--primary);
		stroke-width: 1.8;
		stroke-linejoin: round;
	}
	.sc-core {
		fill: var(--primary);
	}
	.sc-axis-label {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 8.5px;
		letter-spacing: 0.12em;
		fill: #9ca3af;
	}
	.sc-chip-box {
		fill: #15161a;
		stroke: rgb(255 255 255 / 0.08);
		stroke-width: 1;
	}
	.sc-chip-text {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 10px;
		fill: #d1d5db;
	}

	.sc-foot {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		margin-top: auto;
		padding-top: 10px;
	}
	.sc-logo {
		font-size: 15px;
		font-weight: 900;
		font-style: italic;
		letter-spacing: -0.02em;
		color: #fff;
	}
	.sc-logo span {
		color: var(--primary);
	}
	.sc-meta {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 8px;
		line-height: 1.5;
		letter-spacing: 0.12em;
		color: #5b6069;
		text-align: right;
	}
	.sc-meta em {
		font-style: normal;
		color: #8b909a;
	}
	.sc-tools {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.sc-tools button {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		color: #d1d5db;
		background: #15161a;
		border: 1px solid rgb(255 255 255 / 0.12);
		border-radius: 8px;
		transition:
			color 0.16s ease,
			background-color 0.16s ease;
	}
	.sc-tools button:hover {
		color: #fff;
		background: #1d1f24;
	}
	.sc-tools svg {
		width: 16px;
		height: 16px;
	}
	@media (max-width: 520px) {
		/* The reference drops the tools under a full-width card on a phone. */
		.sc-shell {
			flex-direction: column;
			gap: 18px;
		}
		.sc-card {
			width: min(100vw - 32px, 380px);
			height: calc((100vw - 32px) * 1.72);
			max-height: 640px;
		}
		.sc-tools {
			flex-direction: row;
			justify-content: center;
			gap: 14px;
		}
		.sc-tools button {
			border-radius: 9999px;
		}
	}
</style>
