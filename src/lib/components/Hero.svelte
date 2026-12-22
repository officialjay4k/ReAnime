<script lang="ts">
	import { plainText } from '$lib/utils/text';
	import { hires, tmdb } from '$lib/img';
	import { titleOf, type AnimeCardData } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';
	import { goto } from '$app/navigation';

	let { slides = [] }: { slides: AnimeCardData[] } = $props();

	let index = $state(0);
	let hold = $state(false);
	let calm = $state(false);

	// The reference advances every five seconds and keeps going while the pointer is
	// over it. Ours never advanced at all, so the lead slide was the only one anyone
	// saw. Focus pauses it so a keyboard user's place is not stolen mid-read.
	$effect(() => {
		calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	});
	$effect(() => {
		if (slides.length < 2 || hold || calm) return;
		const timer = setInterval(() => (index = (index + 1) % slides.length), 5000);
		return () => clearInterval(timer);
	});

	const backdrop = (slide: AnimeCardData | undefined) =>
		tmdb(slide?.banner_image, 'original') ||
		slide?.cover_image?.extra_large ||
		hires(slide?.cover_image?.large) ||
		'';

	// Every slide sets its own CSS background, so leaving the rule on all of them
	// downloads megabytes nobody has looked at. Only the slide on screen and its two
	// neighbours carry a URL: the outgoing one stays painted for the length of the
	// crossfade, and the incoming one is already decoded when it fades in. Derived
	// from `index` rather than stored, because an effect that writes the state it
	// reads re-runs itself until Svelte gives up (which froze the carousel in prod).
	const warm = (i: number) => {
		const n = slides.length;
		if (n < 2) return true;
		return i === index || i === (index + 1) % n || i === (index - 1 + n) % n;
	};
</script>

{#if slides.length}
	<section class="mb-8">
		<div
			class="sb-bleed relative h-[calc(70vh_/_var(--vz))] w-full overflow-hidden select-none sm:h-[calc(60vh_/_var(--vz))] lg:h-[calc(70vh_/_var(--vz))]"
			role="region"
			aria-label="Hero carousel"
			aria-roledescription="carousel"
		>
			{#each slides as anime, i}
				<div
					class="hero-art hero-art--desktop sb-bleed-layer absolute inset-0"
					style="--art: {warm(i) ? `url(${backdrop(anime)})` : 'none'}; opacity: {i === index
						? 1
						: 0}; transition: opacity 700ms ease-in-out;"
					aria-hidden={i !== index}
				>
					<span class="hero-fill" aria-hidden="true"></span>
					<span class="hero-band" aria-hidden="true"></span>
					<div
						class="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"
					></div>
					<div
						class="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-transparent"
					></div>
				</div>
				<div
					class="hero-art hero-art--mobile absolute inset-0 bg-cover"
					style="--art: {warm(i)
						? `url(${anime.cover_image?.extra_large || hires(anime.cover_image?.large) || tmdb(anime.banner_image, 'w780') || backdrop(anime)})`
						: 'none'}; opacity: {i === index ? 1 : 0}; transition: opacity 700ms ease-in-out;"
					aria-hidden="true"
				>
					<div class="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30"></div>
				</div>
			{/each}

			<div class="absolute right-0 bottom-0 left-0 p-6 sm:p-10 lg:p-16">
				{#each slides as slide, i}
					<div
						class="absolute right-6 bottom-6 left-6 max-w-2xl text-center sm:right-10 sm:bottom-10 sm:left-10 sm:text-left lg:right-16 lg:bottom-16 lg:left-16"
						style="opacity: {i === index ? 1 : 0}; transform: translateY({i === index
							? 0
							: 12}px); transition: opacity 500ms ease-out 150ms, transform 500ms ease-out 150ms; pointer-events: {i ===
						index
							? 'auto'
							: 'none'};"
						aria-hidden={i !== index}
						inert={i !== index}
					>
						<div class="mb-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
							<span class="rounded bg-black/80 px-2 py-1 text-sm font-semibold text-primary"
								>★ {slide.average_score ? (slide.average_score / 10).toFixed(1) : '—'}</span
							>
							{#if slide.format}<span
									class="rounded bg-black/80 px-2 py-1 text-sm font-semibold text-primary"
									>{slide.format}</span
								>{/if}
							{#if slide.season_year}<span
									class="rounded bg-black/80 px-2 py-1 text-sm font-semibold text-primary"
									>{slide.season_year}</span
								>{/if}
						</div>

						{#if slide.clearart}
							<img
								src={slide.clearart}
								alt={titleOf(slide, ui.romajiTitles)}
								fetchpriority={i === index ? 'high' : 'low'}
								class="clearart-shadow mx-auto mb-4 h-auto max-h-16 w-auto max-w-full object-contain sm:mx-0 sm:max-h-20 lg:max-h-24"
							/>
						{:else if i === index}
							<h1
								class="mb-4 line-clamp-1 text-2xl leading-tight font-bold text-white sm:text-4xl lg:text-5xl"
							>
								{titleOf(slide, ui.romajiTitles)}
							</h1>
						{:else}
							<p
								class="mb-4 line-clamp-1 text-2xl leading-tight font-bold text-white sm:text-4xl lg:text-5xl"
							>
								{titleOf(slide, ui.romajiTitles)}
							</p>
						{/if}

						{#if slide.description}
							<p
								class="mx-auto mb-4 line-clamp-3 max-w-xl text-sm text-gray-300 sm:mx-0 sm:text-base"
							>
								{plainText(slide.description)}
							</p>
						{/if}

						<div
							class="mt-4 flex items-center justify-center gap-3 sm:justify-start sm:gap-4 lg:gap-6"
						>
							<button
								type="button"
								onclick={() => goto(`/watch/${slide.anime_id}`)}
								class="group relative flex -skew-x-12 items-center justify-center overflow-hidden bg-primary px-5 py-2 transition duration-300 hover:scale-105 hover:bg-primary/90 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] hover:shadow-primary/50 sm:px-8 sm:py-3"
							>
								<div
									class="absolute -top-1.5 -left-1.5 flex size-5 items-center justify-center bg-black/20"
								></div>
								<div
									class="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center bg-white/20"
								></div>
								<div
									class="pointer-events-none absolute inset-0 flex h-full w-full [transform:translateX(-150%)] justify-center group-hover:[transform:translateX(150%)] group-hover:duration-1000"
								>
									<div class="relative h-full w-12 bg-white/40 blur-[2px]"></div>
								</div>
								<div
									class="relative z-10 flex skew-x-12 items-center gap-2 text-xs font-black tracking-[0.2em] text-black uppercase sm:text-sm"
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
										class="size-4 fill-current sm:size-5"
										><path
											d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"
										></path></svg
									>
									<span>Watch Now</span>
								</div>
							</button>
							<button
								type="button"
								onclick={() => goto(`/anime/${slide.anime_id}`)}
								class="group relative flex -skew-x-12 items-center justify-center overflow-hidden border border-white/20 bg-black/60 px-5 py-2 transition duration-300 hover:scale-105 hover:border-primary/80 hover:bg-black/80 sm:px-8 sm:py-3"
							>
								<div
									class="absolute top-0 right-0 h-full w-1 bg-white/10 transition-colors group-hover:bg-primary/50"
								></div>
								<div
									class="absolute inset-0 bg-gradient-to-r from-primary/0 via-primary/10 to-primary/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
								></div>
								<div
									class="relative z-10 flex skew-x-12 items-center gap-2 text-xs font-bold tracking-[0.2em] text-white uppercase sm:text-sm"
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
										class="size-4 transition-transform group-hover:rotate-12 sm:size-5"
										><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path
											d="M12 8h.01"
										></path></svg
									>
									<span>Details</span>
								</div>
							</button>
						</div>
					</div>
				{/each}
			</div>

			<div class="absolute top-20 right-4 z-40 flex gap-2">
				<button
					aria-label="Previous slide"
					class="rounded border border-white/10 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/80"
					onclick={() => (index = (index - 1 + slides.length) % slides.length)}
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
						class="size-5"><path d="m15 18-6-6 6-6"></path></svg
					>
				</button>
				<button
					aria-label="Next slide"
					class="rounded border border-white/10 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/80"
					onclick={() => (index = (index + 1) % slides.length)}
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
						class="size-5"><path d="m9 18 6-6-6-6"></path></svg
					>
				</button>
			</div>
			<div class="absolute right-6 bottom-6 hidden items-center sm:right-10 sm:bottom-10 sm:flex">
				{#each slides as slide, i}
					<button
						aria-label="Go to {titleOf(slide, ui.romajiTitles)}"
						class="group flex h-6 items-center px-2"
						onclick={() => (index = i)}
					>
						<span
							class="block h-1.5 rounded-full bg-white/30 transition-[width,background-color] duration-300 group-hover:bg-white/50 {i ===
							index
								? 'w-8 !bg-primary'
								: 'w-2'}"
						></span>
					</button>
				{/each}
			</div>
		</div>
	</section>
{/if}

<style>
	/* A background image on a `display: none` element is still fetched, so the
	   phone was downloading the desktop banner for every warm slide and vice
	   versa. Only the layer the breakpoint shows is given the URL. */
	.hero-art--desktop {
		display: none;
	}
	.hero-art--mobile {
		display: block;
		background-position: top;
		background-image: var(--art);
	}
	@media (min-width: 640px) {
		.hero-art--mobile {
			display: none;
			background-image: none;
		}
		.hero-art--desktop {
			display: block;
		}
		/* AniList banners are 1900x400. Stretched to a 70vh hero with `cover` they
		   upscale by half again and go soft, so the banner is drawn at its own aspect
		   (always a downscale, always sharp) and the space under it is filled with a
		   blurred copy of the same frame. */
		.hero-fill,
		.hero-band {
			position: absolute;
			inset: 0;
			background-image: var(--art);
			background-repeat: no-repeat;
		}
		.hero-fill {
			background-position: center 25%;
			background-size: cover;
			filter: blur(26px) brightness(0.55) saturate(1.1);
			transform: scale(1.12);
		}
		.hero-band {
			/* The band is exactly as tall as the banner it draws (AniList ships
			   1900x400), so the fade speaks in that height: a percentage of a layer
			   taller than the picture would have faded below the picture's edge. */
			--band: calc(100vw / 4.75);
			background-position: center top;
			background-size: 100% auto;
			mask-image: linear-gradient(
				to bottom,
				#000 0,
				#000 calc(var(--band) * 0.55),
				transparent calc(var(--band) * 0.96)
			);
			-webkit-mask-image: linear-gradient(
				to bottom,
				#000 0,
				#000 calc(var(--band) * 0.55),
				transparent calc(var(--band) * 0.96)
			);
		}
	}
</style>
