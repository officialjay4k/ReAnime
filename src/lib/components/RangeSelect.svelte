<script lang="ts">
	import '$lib/vendor/leaderboard.css';

	/** The time-range dropdown the leaderboard sections carry. */
	export type RangeId = 'day' | 'week' | 'month';

	const RANGES: { id: RangeId; label: string }[] = [
		{ id: 'day', label: 'Today' },
		{ id: 'week', label: 'This Week' },
		{ id: 'month', label: 'This Month' }
	];

	let {
		value = 'week',
		size = 'sm',
		onchange
	}: { value?: RangeId; size?: 'sm' | 'md'; onchange?: (id: RangeId) => void } = $props();

	let open = $state(false);
	const label = $derived(RANGES.find((r) => r.id === value)?.label ?? 'This Week');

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
		<div class="rs-menu" role="listbox" aria-label="Time range">
			{#each RANGES as option, __key (option.id + ':' + __key)}
				<button
					type="button"
					role="option"
					aria-selected={value === option.id}
					class="rs-item"
					class:rs-active={value === option.id}
					onclick={() => pick(option.id)}
				>
					{option.label}
				</button>
			{/each}
		</div>
	{/if}
</div>
