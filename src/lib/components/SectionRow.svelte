<script lang="ts">
	import type { AnimeCardData } from '$lib/api';
	import AnimeCard from './AnimeCard.svelte';
	import { dragScroll } from '$lib/actions/drag-scroll';
	import { reveal } from '$lib/actions/reveal';

	let {
		title,
		items = [],
		href,
		loading = false
	}: { title: string; items?: AnimeCardData[]; href?: string; loading?: boolean } = $props();

	let track: HTMLDivElement | undefined = $state();
	let atStart = $state(true);
	let atEnd = $state(false);

	const measure = () => {
		if (!track) return;
		atStart = track.scrollLeft <= 8;
		atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
	};

	const slide = (dir: 1 | -1) => {
		if (!track) return;
		track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: 'smooth' });
	};
</script>

<section use:reveal>
	<div class="mb-5 flex items-center justify-between">
		<div class="flex items-center gap-3">
			<div class="h-6 w-1 rounded-full bg-primary"></div>
			<h2 class="text-xl font-bold text-white sm:text-2xl">{title}</h2>
		</div>
		<div class="flex items-center gap-3">
			{#if href}<a
					{href}
					class="text-sm font-medium text-gray-400 transition-colors hover:text-white">View all →</a
				>{/if}
			<div class="hidden gap-1 sm:flex">
				<button
					class="carousel-arrow rounded border border-white/10 bg-black/40 p-1.5 text-white transition-colors hover:bg-black/70 disabled:opacity-30"
					aria-label="Previous {title.toLowerCase()}"
					disabled={atStart}
					onclick={() => slide(-1)}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="24"
						height="24"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						class="size-4"><path d="m15 18-6-6 6-6"></path></svg
					>
				</button>
				<button
					class="carousel-arrow rounded border border-white/10 bg-black/40 p-1.5 text-white transition-colors hover:bg-black/70 disabled:opacity-30"
					aria-label="Next {title.toLowerCase()}"
					disabled={atEnd}
					onclick={() => slide(1)}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="24"
						height="24"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						class="size-4"><path d="m9 18 6-6-6-6"></path></svg
					>
				</button>
			</div>
		</div>
	</div>

	{#if loading}
		<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
			{#each Array(6) as _}
				<div class="animate-pulse">
					<div class="mb-3 aspect-[3/4] w-full rounded-lg bg-white/5"></div>
					<div class="mb-1.5 h-3 w-4/5 rounded bg-white/5"></div>
					<div class="h-2.5 w-2/5 rounded bg-white/5"></div>
				</div>
			{/each}
		</div>
	{:else}
		<div
			class="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			use:dragScroll
			bind:this={track}
			onscroll={measure}
			role="region"
			aria-roledescription="carousel"
			aria-label={title}
		>
			{#each items as anime, __key (anime.anime_id + ':' + __key)}
				<div class="w-[42%] shrink-0 snap-start sm:w-[30%] md:w-[23%] lg:w-[18%] xl:w-[15.2%]">
					<AnimeCard {anime} />
				</div>
			{/each}
		</div>
	{/if}
</section>
