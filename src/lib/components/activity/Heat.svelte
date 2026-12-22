<script lang="ts">
	import type { Heat } from '$lib/activity';

	let { heat }: { heat: Heat } = $props();

	let tip = $state<{
		x: number;
		y: number;
		below: boolean;
		start: boolean;
		end: boolean;
		date: string;
		detail: string;
	} | null>(null);

	const split = (title: string) => {
		const at = title.indexOf(': ');
		const date = at === -1 ? title : title.slice(0, at);
		const rest = at === -1 ? '' : title.slice(at + 2);
		return { date, detail: /^nothing$/i.test(rest.trim()) ? 'Nothing watched' : rest };
	};

	// Placed from the cell's own box, like the punchcard, so the tip follows the real
	// gap and still fits when the cell sits at the grid's edge.
	function show(event: PointerEvent, title: string) {
		const cell = event.currentTarget as HTMLElement;
		const grid = cell.parentElement as HTMLElement | null;
		if (!grid) return;
		const c = cell.getBoundingClientRect();
		const g = grid.getBoundingClientRect();
		const x = c.left - g.left + c.width / 2;
		const y = c.top - g.top + c.height / 2;
		tip = { x, y, below: y < 64, start: x < 72, end: x > g.width - 72, ...split(title) };
	}
</script>

<div class="heat is-fluid" style="--cols: {heat.cols}" aria-label={heat.aria}>
	<div class="heat-months" aria-hidden="true">
		{#each heat.months as month (month.col)}
			<span style="--col: {month.col}">{month.label}</span>
		{/each}
	</div>
	<div class="heat-grid is-loaded" onpointerleave={() => (tip = null)}>
		{#each heat.cells as cell (`${cell.col}:${cell.row}`)}
			<span
				class="heat-cell is-{cell.level}"
				style="--col: {cell.col}; --row: {cell.row}"
				aria-label={cell.title}
				onpointerenter={(event) => show(event, cell.title)}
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
				<span>{tip.date}</span>
				<b>{tip.detail}</b>
			</span>
		{/if}
	</div>
</div>
