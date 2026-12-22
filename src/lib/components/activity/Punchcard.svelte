<script lang="ts">
	import type { Punch } from '$lib/activity';

	let { punch }: { punch: Punch } = $props();

	const level = (count: number): number => {
		if (!count || !punch.max) return 0;
		const share = count / punch.max;
		return share > 0.75 ? 4 : share > 0.5 ? 3 : share > 0.25 ? 2 : 1;
	};

	let active = $state<number | null>(null);
	let tip = $state<{
		x: number;
		y: number;
		below: boolean;
		start: boolean;
		end: boolean;
		i: number;
	} | null>(null);

	function onKey(event: KeyboardEvent) {
		if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
		event.preventDefault();
		const step = event.key === 'ArrowRight' ? 1 : -1;
		const next = active === null ? (step > 0 ? 0 : 167) : active + step;
		active = Math.max(0, Math.min(167, next));
	}

	const day = (index: number) => punch.days[Math.floor(index / 24)];
	const hour = (index: number) => `${String(index % 24).padStart(2, '0')}:00`;
	const endHour = (index: number) => `${String((index % 24) + 1).padStart(2, '0')}:00`;
	const count = (index: number) => punch.cells[index] ?? 0;
	const label = (index: number) =>
		`${day(index)} ${hour(index)} — ${count(index)} ${count(index) === 1 ? 'episode' : 'episodes'}`;

	// Placed from the cell's own box rather than a var per cell, so the tip follows
	// the real gap and still fits when the cell sits at the grid's edge.
	function show(event: PointerEvent, i: number) {
		const cell = event.currentTarget as HTMLElement;
		const grid = cell.parentElement as HTMLElement | null;
		if (!grid) return;
		const c = cell.getBoundingClientRect();
		const g = grid.getBoundingClientRect();
		const x = c.left - g.left + c.width / 2;
		const y = c.top - g.top + c.height / 2;
		tip = { x, y, below: y < 64, start: x < 72, end: x > g.width - 72, i };
	}
</script>

<div class="pc">
	<div class="pc-hours" aria-hidden="true">
		{#each punch.hours as h, i (h)}
			<span style="--h: {i * 6}">{h}</span>
		{/each}
	</div>
	<div class="pc-body">
		<div class="pc-days" aria-hidden="true">
			{#each punch.days as d (d)}
				<span>{d}</span>
			{/each}
		</div>
		<div
			class="pc-grid"
			role="group"
			aria-label="Episodes by weekday and hour. Use the arrow keys to read each hour."
			tabindex="0"
			onkeydown={onKey}
			onpointerleave={() => (tip = null)}
		>
			{#each punch.cells as c, i (i)}
				<span
					class="pc-cell is-{level(c)}"
					class:is-active={active === i || tip?.i === i}
					aria-hidden="true"
					onpointerenter={(event) => show(event, i)}
				></span>
			{/each}
			{#if tip}
				<span
					class="pc-tip"
					class:is-below={tip.below}
					class:is-start={tip.start}
					class:is-end={tip.end}
					style="--x: {tip.x}px; --y: {tip.y}px"
				>
					<span>{day(tip.i)} {hour(tip.i)} to {endHour(tip.i)}</span>
					<span
						>{count(tip.i)
							? `${count(tip.i)} ${count(tip.i) === 1 ? 'episode' : 'episodes'}`
							: 'Nothing watched'}</span
					>
				</span>
			{/if}
		</div>
		<span class="pc-live" role="status">{active === null ? '' : label(active)}</span>
	</div>
</div>
