<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		children,
		open: startOpen = true
	}: { title: string; children: Snippet; open?: boolean } = $props();

	let open = $state(startOpen);
</script>

<div
	class="sidebar-section c-1lw77zl rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-white backdrop-blur-sm transition duration-200 hover:border-white/[0.15] hover:bg-white/[0.06] {open
		? 'sidebar-expanded'
		: ''}"
>
	<button
		class="c-1lw77zl flex w-full items-center justify-between text-lg font-semibold transition-colors duration-200 focus:outline-none"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		{title}
		<svg
			class="c-1lw77zl transition-transform duration-300 {open ? '-rotate-90' : ''}"
			width="1em"
			height="1em"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"><path d="M15.5 19l-7-7 7-7" class="c-1lw77zl"></path></svg
		>
	</button>
	{#if open}
		<div class="c-1lw77zl mt-3">
			<ul class="c-1lw77zl mb-1 space-y-2 pt-0.5">
				{@render children()}
			</ul>
		</div>
	{/if}
</div>
