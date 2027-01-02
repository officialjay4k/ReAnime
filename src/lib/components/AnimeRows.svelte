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
const size = Math.ceil(rows.length / 2);
return [rows.slice(0, size), rows.slice(size)].filter((r) => r.length);
});
</script>

{#if mobile}
<!-- Two fixed columns rather than a rail: a half-clipped second card reads as a
     bug, and a phone has no hover to reveal the rest. -->
<div class="grid grid-cols-2 gap-3 pt-4 pb-4">
{#each rows as anime, key (anime.anime_id + ':' + key)}
<AnimeCard {anime} />
{/each}
</div>
{:else}
{#each split as row, i}
<div class="flex gap-4 overflow-x-auto px-1 pt-4 pb-4 [scrollbar-width:thin]">
{#each row as anime, key (anime.anime_id + ':' + i + ':' + key)}
<div class="w-[180px] shrink-0">
<AnimeCard {anime} />
</div>
{/each}
</div>
{/each}
{/if}
