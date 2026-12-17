<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		updated,
		documentTitle,
		children
	}: { title: string; updated?: string; documentTitle?: string; children: Snippet } = $props();
</script>

<svelte:head>
	<title>{documentTitle ?? title}</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">{title}</h1>
	{#if updated}<p class="mt-1 text-xs text-zinc-500">Last updated {updated}</p>{/if}
	<div
		class="mt-6 space-y-4 text-sm leading-relaxed text-zinc-400 [&_h2]:mt-6 [&_h2]:text-sm [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-4 [&_li]:list-disc [&_strong]:text-zinc-200"
	>
		{@render children()}
	</div>
</div>
