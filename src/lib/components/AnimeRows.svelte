<script lang="ts">
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	let { rows = [] }: { rows: any[] } = $props();
	const half = $derived(Math.ceil(rows.length / 2));
	const first = $derived(rows.slice(0, half));
	const second = $derived(rows.slice(half));
</script>

{#each [first, second] as row, i}
	{#if row.length}
		<div class="flex gap-4 overflow-x-auto pb-3 [scrollbar-width:thin]">
			{#each row as anime, key (anime.anime_id + ':' + i + ':' + key)}
				<AnimeCard {anime} variant="wide" />
			{/each}
		</div>
	{/if}
{/each}
