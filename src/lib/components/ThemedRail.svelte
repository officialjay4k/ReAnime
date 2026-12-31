<script lang="ts">
	import AnimeRows from '$lib/components/AnimeRows.svelte';
	import { reveal } from '$lib/actions/reveal';
	let {
		title,
		subtitle = '',
		rows = []
	}: { title: string; subtitle?: string; rows: any[] } = $props();
</script>

{#if rows.length}
	<section class="mt-10" use:reveal>
		<div class="mb-4 flex items-end justify-between gap-3">
			<div>
				<h2 class="text-xl font-black tracking-tight text-white sm:text-2xl">{title}</h2>
				{#if subtitle}<p class="mt-1 text-xs text-zinc-500">{subtitle}</p>{/if}
			</div>
		</div>
		<AnimeRows {rows} />
	</section>
{/if}
