<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children, open: startOpen = true }: { title: string; children: Snippet; open?: boolean } =
		$props();

	let open = $state(startOpen);
</script>

<div class="overflow-hidden rounded-xl border border-white/10 bg-[#0a0a0a]">
	<button
		class="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:bg-white/5"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		{title}
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
			class="size-4 text-zinc-500 transition-transform {open ? '' : '-rotate-90'}"><path d="m6 9 6 6 6-6"></path></svg
		>
	</button>
	{#if open}
		<div class="border-t border-white/5 px-3 py-2">{@render children()}</div>
	{/if}
</div>
