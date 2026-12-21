<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const user = $derived(data.user ?? {});
	const stats = $derived(
		data.stats ?? { episodesWatched: 0, daysWatched: 0, titlesScored: 0, inList: {} }
	);
	const inList = $derived({
		watching: 0,
		completed: 0,
		planned: 0,
		paused: 0,
		dropped: 0,
		total: 0,
		...(stats.inList ?? {})
	});
	const level = $derived(data.xp?.level ?? 1);
	const into = $derived(data.xp?.xpIntoLevel ?? 0);
	const cost = $derived(data.xp?.xpLevelCost ?? 22);
	const listTotal = $derived(inList.total || 0);
	const pct = (n: number) => (listTotal ? Math.round((n / listTotal) * 100) : 0);

	/** Where their list stands: the three bands the reference draws in its donut. */
	const bands = $derived([
		{ label: 'Watching', value: inList.watching + inList.paused, colour: 'var(--primary)' },
		{ label: 'Completed', value: inList.completed, colour: '#38bdf8' },
		{ label: 'Planning', value: inList.planned + inList.dropped, colour: '#f59e0b' }
	]);

	const donut = $derived.by(() => {
		const total = bands.reduce((sum, b) => sum + b.value, 0);
		let at = 0;
		return bands.map((b) => {
			const sweep = total ? (b.value / total) * 360 : 0;
			const seg = { ...b, from: at, to: at + sweep };
			at += sweep;
			return seg;
		});
	});
	const arc = (from: number, to: number, r = 30) => {
		const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
		const x1 = 40 + Math.cos(rad(from)) * r;
		const y1 = 40 + Math.sin(rad(from)) * r;
		const x2 = 40 + Math.cos(rad(to)) * r;
		const y2 = 40 + Math.sin(rad(to)) * r;
		return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
	};

	const ranges = ['30 days', '90 days', '1 year', 'All time'] as const;
	let range = $state<(typeof ranges)[number]>('30 days');
	/** We keep no dated history rows, so only the lifetime range can show numbers. */
	const lifetime = $derived(range === 'All time');

	const joined = $derived(
		user.createdAt
			? new Date(user.createdAt).toLocaleDateString('en-US', {
					month: 'long',
					day: 'numeric',
					year: 'numeric'
				})
			: null
	);

	const months = [
		'DEC',
		'JAN',
		'FEB',
		'MAR',
		'APR',
		'MAY',
		'JUN',
		'JUL',
		'AUG',
		'SEP',
		'OCT',
		'NOV',
		'DEC'
	];
	const weeks = 53;
	const cells = $derived(Array.from({ length: weeks * 7 }, () => 0));
</script>

<div class="ac-page">
	<a class="ac-back" href="/@{user.username}">
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"
			><path d="M19 12H5M12 19l-7-7 7-7" /></svg
		>
		Profile
	</a>

	<header class="ac-head">
		<div class="ac-avatar">
			{#if user.avatar || user.pfp}
				<img src={user.avatar || user.pfp} alt="" />
			{:else}
				<span>{(user.username ?? '?').slice(0, 2).toUpperCase()}</span>
			{/if}
		</div>
		<div class="ac-id">
			<h1>{user.displayName || user.username}</h1>
			<p>@{user.username} · Activity</p>
		</div>
		<div class="ac-xp">
			<div class="ac-xp-row">
				<span>Level {level}</span>
				<span>{into.toLocaleString()} / {cost.toLocaleString()} XP</span>
			</div>
			<div class="ac-bar">
				<i style="width:{Math.min(100, (into / Math.max(1, cost)) * 100)}%"></i>
			</div>
			<p class="ac-streak">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"><path d="M12 3c3 4 6 6 6 10a6 6 0 1 1-12 0c0-4 3-6 6-10z" /></svg
				>
				No streak running{joined ? ` · joined ${joined}` : ''}
			</p>
		</div>
	</header>

	<div class="ac-grid">
		<section class="ac-card ac-card--wide" aria-labelledby="ac-year">
			<h2 id="ac-year">Past year</h2>
			<p class="ac-sub">
				{stats.daysWatched ?? 0} active days · {stats.episodesWatched ?? 0} episodes · 0 comments &amp;
				posts
			</p>
			<div class="ac-heat">
				<div class="ac-months">
					{#each months as m}<span>{m}</span>{/each}
				</div>
				<div class="ac-cells" style="--weeks:{weeks}">
					{#each cells as __cell, i (i)}<i class="d0"></i>{/each}
				</div>
				<div class="ac-legend">
					Less <i class="d0"></i><i class="d1"></i><i class="d2"></i><i class="d3"></i> More
				</div>
			</div>
		</section>

		<section class="ac-card" aria-labelledby="ac-lib">
			<h2 id="ac-lib">Library</h2>
			<p class="ac-sub">Where their list stands today</p>
			<div class="ac-lib">
				<svg viewBox="0 0 80 80" class="ac-donut" role="img" aria-label="Library breakdown">
					<circle cx="40" cy="40" r="30" class="ac-donut-track" />
					{#each donut.filter((d) => d.value > 0) as d (d.label)}
						<path d={arc(d.from, d.to)} stroke={d.colour} class="ac-donut-arc" />
					{/each}
					<text x="40" y="45" text-anchor="middle" class="ac-donut-num">{listTotal}</text>
				</svg>
				<ul class="ac-lib-list">
					{#each bands as b (b.label)}
						<li>
							<span class="ac-lib-label">{b.label}</span>
							<span class="ac-lib-bar"
								><i style="width:{pct(b.value)}%; background:{b.colour}"></i></span
							>
							<span class="ac-lib-pct">{pct(b.value)}%</span>
						</li>
					{/each}
				</ul>
			</div>
		</section>
	</div>

	<nav class="ac-ranges" aria-label="Activity range">
		{#each ranges as r (r)}
			<button
				type="button"
				class:is-on={range === r}
				aria-pressed={range === r}
				onclick={() => (range = r)}>{r}</button
			>
		{/each}
	</nav>

	{#if range === '30 days'}
		<p class="ac-cmp">Compared with the 30 days before</p>
	{/if}

	<div class="ac-tiles">
		{#each [{ label: 'Watch time', value: lifetime ? '0m' : '0m' }, { label: 'Episodes', value: lifetime ? String(stats.episodesWatched ?? 0) : '0' }, { label: 'Anime', value: lifetime ? String(inList.total ?? 0) : '0' }, { label: 'Completed', value: lifetime ? String(inList.completed ?? 0) : '0' }, { label: 'Comments', value: '0' }, { label: 'Active days', value: lifetime ? String(stats.daysWatched ?? 0) : '0 / 30' }] as tile (tile.label)}
			<div class="ac-tile">
				<span>{tile.label}</span>
				<strong>{tile.value}</strong>
			</div>
		{/each}
	</div>

	<div class="ac-grid">
		<section class="ac-card ac-card--wide" aria-labelledby="ac-watch">
			<h2 id="ac-watch">Watch time</h2>
			<p class="ac-sub">Per day, active on {stats.daysWatched ?? 0} of 30 days</p>
			<div class="ac-chart">
				<div class="ac-axis"><span>15m</span><span>0</span></div>
				<p class="ac-empty">No episodes watched in this range</p>
				<div class="ac-xlabels">
					<span>Nov 26</span><span>Dec 1</span><span>Dec 6</span><span>Dec 11</span><span
						>Dec 16</span
					><span>Dec 21</span>
				</div>
			</div>
		</section>

		<section class="ac-card" aria-labelledby="ac-genres">
			<h2 id="ac-genres">Top genres</h2>
			<p class="ac-sub">By episodes watched</p>
			<p class="ac-empty">Nothing watched in this range</p>
		</section>
	</div>

	<div class="ac-grid">
		<section class="ac-card ac-card--wide" aria-labelledby="ac-when">
			<h2 id="ac-when">When they watch</h2>
			<p class="ac-sub">Episodes by weekday and hour, in your local time</p>
			<div class="ac-when">
				<div class="ac-hours">
					<span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span>
				</div>
				{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as day (day)}
					<div class="ac-when-row">
						<span>{day}</span>
						<div>
							{#each Array(24) as __h, i (i)}<i></i>{/each}
						</div>
					</div>
				{/each}
			</div>
		</section>

		<section class="ac-card" aria-labelledby="ac-most">
			<h2 id="ac-most">Most watched</h2>
			<p class="ac-sub">Last 30 days</p>
			<p class="ac-empty">Nothing watched in this range</p>
		</section>
	</div>
</div>

<style>
	.ac-page {
		max-width: 1400px;
		margin: 0 auto;
		padding: 12px clamp(12px, 2.4vw, 28px) 64px;
	}
	.ac-back {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		font-size: 13px;
		color: #9ca3af;
	}
	.ac-back:hover {
		color: #fff;
	}
	.ac-back svg {
		width: 15px;
		height: 15px;
	}
	.ac-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
		padding: 8px 0 24px;
	}
	.ac-avatar {
		display: grid;
		place-items: center;
		width: 76px;
		height: 76px;
		overflow: hidden;
		font-size: 1.4rem;
		font-weight: 800;
		color: #fff;
		background: #14151a;
		border-radius: 14px;
	}
	.ac-avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.ac-id h1 {
		font-size: 1.6rem;
		font-weight: 800;
		line-height: 1.15;
		color: #fff;
	}
	.ac-id p {
		font-size: 0.82rem;
		color: #8b929e;
	}
	.ac-xp {
		margin-left: auto;
		min-width: 240px;
	}
	.ac-xp-row {
		display: flex;
		justify-content: space-between;
		font-size: 0.75rem;
		color: #d1d5db;
	}
	.ac-bar {
		height: 6px;
		margin-top: 6px;
		overflow: hidden;
		background: #1b1c21;
		border-radius: 99px;
	}
	.ac-bar i {
		display: block;
		height: 100%;
		background: linear-gradient(90deg, var(--primary), #86efac);
	}
	.ac-streak {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 8px;
		font-size: 0.72rem;
		color: #8b929e;
	}
	.ac-streak svg {
		width: 13px;
		height: 13px;
	}
	.ac-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: 16px;
		margin-bottom: 16px;
	}
	@media (min-width: 900px) {
		.ac-grid {
			grid-template-columns: 1.55fr 1fr;
		}
	}
	.ac-card {
		padding: 18px;
		background: #0b0c10;
		border: 1px solid rgb(255 255 255 / 0.06);
		border-radius: 12px;
	}
	.ac-card h2 {
		font-size: 1rem;
		font-weight: 800;
		color: #fff;
	}
	.ac-sub {
		margin-top: 2px;
		font-size: 0.75rem;
		color: #8b929e;
	}
	.ac-heat {
		position: relative;
		margin-top: 14px;
	}
	.ac-months {
		display: grid;
		grid-template-columns: repeat(13, 1fr);
		font-size: 9px;
		letter-spacing: 0.08em;
		color: #6b7280;
	}
	.ac-cells {
		display: grid;
		grid-auto-flow: column;
		grid-template-rows: repeat(7, 1fr);
		grid-template-columns: repeat(var(--weeks), 1fr);
		gap: 3px;
		margin-top: 6px;
	}
	.ac-cells i {
		aspect-ratio: 1;
		border-radius: 2px;
	}
	.d0 {
		background: #17181d;
	}
	.d1 {
		background: color-mix(in oklch, var(--primary) 30%, #17181d);
	}
	.d2 {
		background: color-mix(in oklch, var(--primary) 62%, #17181d);
	}
	.d3 {
		background: var(--primary);
	}
	.ac-legend {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 4px;
		margin-top: 10px;
		font-size: 10px;
		color: #6b7280;
	}
	.ac-legend i {
		width: 10px;
		height: 10px;
		border-radius: 2px;
	}
	.ac-lib {
		display: flex;
		align-items: center;
		gap: 18px;
		margin-top: 18px;
	}
	.ac-donut {
		width: 96px;
		flex: none;
	}
	.ac-donut-track,
	.ac-donut-arc {
		fill: none;
		stroke-width: 9;
	}
	.ac-donut-track {
		stroke: #1b1c21;
	}
	.ac-donut-arc {
		stroke-linecap: butt;
	}
	.ac-donut-num {
		fill: #fff;
		font-size: 15px;
		font-weight: 800;
	}
	.ac-lib-list {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 8px;
	}
	.ac-lib-list li {
		display: grid;
		grid-template-columns: 74px 1fr 34px;
		align-items: center;
		gap: 8px;
		font-size: 0.72rem;
	}
	.ac-lib-label {
		color: #d1d5db;
	}
	.ac-lib-bar {
		height: 5px;
		overflow: hidden;
		background: #1b1c21;
		border-radius: 99px;
	}
	.ac-lib-bar i {
		display: block;
		height: 100%;
	}
	.ac-lib-pct {
		color: #9ca3af;
		text-align: right;
	}
	.ac-ranges {
		display: flex;
		gap: 20px;
		margin: 8px 0 4px;
		border-bottom: 1px solid rgb(255 255 255 / 0.07);
	}
	.ac-ranges button {
		min-height: 44px;
		font-size: 0.86rem;
		color: #8b929e;
		border-bottom: 2px solid transparent;
	}
	.ac-ranges button.is-on {
		color: #fff;
		border-bottom-color: var(--primary);
	}
	.ac-cmp {
		margin: 10px 0 0;
		font-size: 0.72rem;
		color: #8b929e;
	}
	.ac-tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 12px;
		margin: 14px 0 16px;
	}
	.ac-tile {
		padding: 12px 14px;
		background: #0b0c10;
		border: 1px solid rgb(255 255 255 / 0.06);
		border-radius: 10px;
	}
	.ac-tile span {
		display: block;
		font-size: 0.72rem;
		color: #9ca3af;
	}
	.ac-tile strong {
		display: block;
		margin-top: 4px;
		font-size: 1.5rem;
		font-weight: 800;
		color: #fff;
	}
	.ac-chart {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 220px;
		margin-top: 12px;
		border-top: 1px solid rgb(255 255 255 / 0.05);
		border-bottom: 1px solid rgb(255 255 255 / 0.05);
	}
	.ac-axis {
		position: absolute;
		top: 8px;
		left: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		height: calc(100% - 26px);
		font-size: 10px;
		color: #6b7280;
	}
	.ac-empty {
		display: grid;
		place-items: center;
		min-height: 120px;
		font-size: 0.82rem;
		color: #9ca3af;
		text-align: center;
	}
	.ac-xlabels {
		position: absolute;
		right: 0;
		bottom: 6px;
		left: 26px;
		display: flex;
		justify-content: space-between;
		font-size: 10px;
		color: #6b7280;
	}
	.ac-when {
		margin-top: 14px;
	}
	.ac-hours {
		display: flex;
		justify-content: space-between;
		padding-left: 42px;
		font-size: 10px;
		color: #6b7280;
	}
	.ac-when-row {
		display: grid;
		grid-template-columns: 34px 1fr;
		align-items: center;
		gap: 8px;
		margin-top: 4px;
		font-size: 10px;
		color: #6b7280;
	}
	.ac-when-row div {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		gap: 3px;
	}
	.ac-when-row i {
		aspect-ratio: 1;
		background: #17181d;
		border-radius: 2px;
	}
	@media (max-width: 560px) {
		.ac-head {
			gap: 12px;
		}
		.ac-xp {
			margin-left: 0;
			width: 100%;
		}
	}
</style>
