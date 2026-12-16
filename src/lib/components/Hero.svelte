<script lang="ts">
	import { titleOf, type AnimeCardData } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';

	let { slides = [] }: { slides: AnimeCardData[] } = $props();

	let index = $state(0);
	let paused = $state(false);

	$effect(() => {
		if (paused || slides.length < 2) return;
		const id = setInterval(() => (index = (index + 1) % slides.length), 7000);
		return () => clearInterval(id);
	});

	// A background image that will not paint yet still costs a frame on every
	// transition, so warm the next two slides ahead of the swap.
	$effect(() => {
		for (const offset of [1, 2]) {
			const next = slides[(index + offset) % slides.length];
			if (next?.banner_image) new Image().src = next.banner_image.replace('/w1280/', '/w300/');
		}
	});

	const current = $derived(slides[index]);
	const title = $derived(current ? titleOf(current, ui.romajiTitles) : '');
	const desc = $derived(
		(current as any)?.description
			? String((current as any).description).replace(/\s+/g, ' ').slice(0, 320)
			: ''
	);
</script>

{#if current}
	<section class="mb-8">
		<div
			class="sb-bleed relative h-[calc(70vh_/_var(--vz))] w-full overflow-hidden select-none sm:h-[calc(60vh_/_var(--vz))] lg:h-[calc(70vh_/_var(--vz))]"
			role="region"
			aria-label="Hero carousel"
			aria-roledescription="carousel"
			onmouseenter={() => (paused = true)}
			onmouseleave={() => (paused = false)}
		>
			{#each slides as anime, i}
				<div
					class="sb-bleed-layer absolute inset-0 hidden bg-cover bg-[center_25%] sm:block"
					style="background-image: url(&quot;{anime.banner_image || anime.cover_image.extra_large}&quot;); opacity: {i === index
						? 1
						: 0}; transition: opacity 700ms ease-in-out;"
					aria-hidden={i !== index}
				>
					<div class="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
					<div class="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-transparent"></div>
				</div>
				<div
					class="absolute inset-0 bg-cover bg-top sm:hidden"
					style="background-image: url(&quot;{anime.cover_image.large}&quot;); opacity: {i === index
						? 1
						: 0}; transition: opacity 700ms ease-in-out;"
					aria-hidden="true"
				>
					<div class="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30"></div>
				</div>
			{/each}

			<div class="relative z-20 flex h-full items-end pb-12 sm:items-center sm:pb-0">
				<div class="max-w-xl px-4 sm:max-w-2xl sm:px-8 lg:max-w-3xl lg:px-12">
					<div class="mb-3 flex items-center gap-2 text-xs font-medium text-primary">
						<span class="rounded bg-primary/15 px-2 py-1 tracking-widest uppercase">#{current.format}</span>
						{#if current.season_year}<span class="text-gray-400">{current.season_year}</span>{/if}
						<span class="text-gray-500">·</span>
						<span class="text-gray-400">{current.average_score}%</span>
					</div>
					<h2 class="mb-3 text-2xl leading-tight font-black text-white sm:text-4xl lg:text-5xl">{title}</h2>
					<p class="mx-auto line-clamp-3 max-w-full text-sm text-gray-300 sm:mx-0 sm:text-base">{desc}</p>

					<div class="mt-4 flex items-center justify-center gap-3 sm:justify-start sm:gap-4 lg:gap-6">
						<a
							href="/watch/{current.anime_id}"
							class="group relative flex -skew-x-12 items-center justify-center overflow-hidden bg-primary px-5 py-2 transition duration-300 hover:scale-105 hover:bg-primary/90 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] hover:shadow-primary/50 sm:px-8 sm:py-3"
						>
							<div class="absolute -top-1.5 -left-1.5 flex size-5 items-center justify-center bg-black/20"></div>
							<div class="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center bg-white/20"></div>
							<div class="pointer-events-none absolute inset-0 flex h-full w-full [transform:translateX(-150%)] justify-center group-hover:[transform:translateX(150%)] group-hover:duration-1000">
								<div class="relative h-full w-12 bg-white/40 blur-[2px]"></div>
							</div>
							<div class="relative z-10 flex skew-x-12 items-center gap-2 text-xs font-black tracking-[0.2em] text-black uppercase sm:text-sm">
								<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" class="size-4 sm:size-5" aria-hidden="true"><use href="#pr-icon-play"></use></svg>
								<span>Watch Now</span>
							</div>
						</a>
						<a
							href="/anime/{current.anime_id}"
							class="group relative flex -skew-x-12 items-center justify-center overflow-hidden border border-white/20 bg-black/60 px-5 py-2 transition duration-300 hover:scale-105 hover:border-primary/80 hover:bg-black/80 sm:px-8 sm:py-3"
						>
							<div class="absolute top-0 right-0 h-full w-1 bg-white/10 transition-colors group-hover:bg-primary/50"></div>
							<div class="absolute inset-0 bg-gradient-to-r from-primary/0 via-primary/10 to-primary/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"></div>
							<div class="relative z-10 flex skew-x-12 items-center gap-2 text-xs font-bold tracking-[0.2em] text-white uppercase sm:text-sm">
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4 transition-transform group-hover:rotate-12 sm:size-5"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>
								<span>Details</span>
							</div>
						</a>
					</div>
				</div>
			</div>

			<div class="absolute top-20 right-4 z-40 flex gap-2">
				<button
					aria-label="Previous slide"
					class="rounded border border-white/10 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/80"
					onclick={() => (index = (index - 1 + slides.length) % slides.length)}
				>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-5"><path d="m15 18-6-6 6-6"></path></svg>
				</button>
				<button
					aria-label="Next slide"
					class="rounded border border-white/10 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/80"
					onclick={() => (index = (index + 1) % slides.length)}
				>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-5"><path d="m9 18 6-6-6-6"></path></svg>
				</button>
			</div>

			<div class="absolute right-6 bottom-6 z-30 hidden items-center sm:right-10 sm:bottom-10 sm:flex">
				{#each slides as slide, i}
					<button aria-label="Go to {titleOf(slide, ui.romajiTitles)}" class="group flex h-6 items-center px-2" onclick={() => (index = i)}>
						<span
							class="block h-1.5 rounded-full bg-white/30 transition-[width,background-color] duration-300 group-hover:bg-white/50 {i === index
								? 'w-8 !bg-primary'
								: 'w-2'}"
						></span>
					</button>
				{/each}
			</div>
		</div>
	</section>
{/if}
