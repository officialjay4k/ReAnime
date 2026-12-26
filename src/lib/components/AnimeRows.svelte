<script lang="ts">
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	let { rows = [] }: { rows: any[] } = $props();
	let mobile = $state(false);
	$effect(() => {
		const mq = matchMedia('(max-width: 640px)');
		const sync = () => (mobile = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	const split = $derived.by(() => {
		const count = mobile ? 3 : 2;
		const size = Math.ceil(rows.length / count);
		return Array.from({ length: count }, (_, i) => rows.slice(i * size, (i + 1) * size)).filter(
			(r) => r.length
		);
	});
</script>

{#each split as row, i}
	{#if row.length}
		<div class="flex gap-4 overflow-x-auto px-1 pt-4 pb-4 [scrollbar-width:thin]">
			{#each row as anime, key (anime.anime_id + ':' + i + ':' + key)}
				<div class="w-[calc(50vw-18px)] shrink-0 sm:w-[380px]">
					<AnimeCard {anime} variant="wide" />
				</div>
			{/each}
		</div>
	{/if}
{/each}
