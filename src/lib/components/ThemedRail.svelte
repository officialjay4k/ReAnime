<script lang="ts">
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	let {
		title,
		subtitle = '',
		rows = []
	}: { title: string; subtitle?: string; rows: any[] } = $props();
</script>

{#if rows.length}
	<section class="mt-10">
		<div class="mb-4 flex items-end justify-between gap-3">
			<div>
				<h2 class="text-xl font-black tracking-tight text-white sm:text-2xl">{title}</h2>
				{#if subtitle}<p class="mt-1 text-xs text-zinc-500">{subtitle}</p>{/if}
			</div>
		</div>
		<div
			class="select-none grid grid-flow-col grid-rows-2 auto-cols-[380px] gap-4 overflow-x-auto pb-2"
		>
			{#each rows as anime, key (anime.anime_id + ':' + key)}
				<AnimeCard {anime} variant="wide" />
			{/each}
		</div>
	</section>
{/if}
