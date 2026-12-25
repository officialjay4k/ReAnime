<script lang="ts">
	import '$lib/vendor/leaderboard.css';
	import { menuGlass } from '$lib/glass';

	/** The time-range dropdown the leaderboard sections carry. */
	export type RangeId = 'completed' | 'shards';

	const RANGES: { id: RangeId; label: string }[] = [
		{ id: 'completed', label: 'Most Completed' },
		{ id: 'shards', label: 'Most Shards' }
	];

	let {
		value = 'completed',
		size = 'sm',
		onchange
	}: { value?: RangeId; size?: 'sm' | 'md'; onchange?: (id: RangeId) => void } = $props();

	let open = $state(false);
	const label = $derived(RANGES.find((r) => r.id === value)?.label ?? 'Most Completed');

	function pick(id: RangeId) {
		open = false;
		onchange?.(id);
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') open = false;
	}
</script>

<svelte:window {onkeydown} />

<div class="relative inline-block">
	<button
		type="button"
		class="rs-trigger flex items-center gap-1.5 px-2.5 py-1 font-mono tracking-widest uppercase {size ===
		'md'
			? 'text-sm'
			: 'text-xs'}"
		class:rs-open={open}
		aria-expanded={open}
		aria-haspopup="listbox"
		onclick={() => (open = !open)}
	>
		<span>{label}</span>
		<svg class="size-3 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
			<path
				fill-rule="evenodd"
				d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
				clip-rule="evenodd"
			/>
		</svg>
	</button>
	{#if open}
		<div
			{@attach menuGlass({ radius: 0 })}
			class="lg-frost rs-menu absolute top-full left-1/2 z-50 mt-2 flex w-max min-w-[10rem] origin-top -translate-x-1/2 flex-col animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-150 c-af3y0y"
			role="listbox"
			aria-label="Time range"
		>
			{#each RANGES as option, __key (option.id + ':' + __key)}
				<button
					type="button"
					role="option"
					aria-selected={value === option.id}
					class="rs-item flex items-center gap-2.5 px-3 py-2 text-left font-mono text-[.68rem] tracking-widest uppercase c-af3y0y"
					class:rs-active={value === option.id}
					onclick={() => pick(option.id)}
				>
					<span class="rs-mark c-af3y0y"></span>
					{option.label}
				</button>
			{/each}
		</div>
	{/if}
</div>
