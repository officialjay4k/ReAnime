<script lang="ts">
	import { plainText } from '$lib/utils/text';
	import { hires, tmdb } from '$lib/img';
	import { titleOf, type AnimeCardData } from '$lib/api';
	import { toasts, ui } from '$lib/stores/app.svelte';
	import { goto } from '$app/navigation';
	import { controlGlass } from '$lib/glass';
	import { onMount } from 'svelte';

	let { slides = [] }: { slides: AnimeCardData[] } = $props();

	let index = $state(0);
	// The first backdrop is the largest paint on the page, so it must land at once: a
	// 700 ms fade up from zero is what the browser counts as the LCP. The transition
	// arms after the first frame, where it serves slide changes.
	let settled = $state(false);
	onMount(() => {
		requestAnimationFrame(() => (settled = true));
	});
	let heroVisible = $state(true);
	let playingTrailer = $state(false);
	// Set by the trailer control; the carousel never starts a video by itself.
	let trailerRequested = $state(false);
	let zoomDone = $state(false);
	let trailerFrame: HTMLIFrameElement | null = $state(null);
	let trailerMuted = $state(true);
	let ytPlayer: any = null;
	let heroNode: HTMLElement | null = $state(null);
	let advanceTimer: ReturnType<typeof setTimeout> | undefined;
	let trailers = $state<Record<string, any>>({});
	function goTo(next: number) {
		playingTrailer = false;
		trailerRequested = false;
		trailerMuted = true;
		zoomDone = false;
		index = ((next % slides.length) + slides.length) % slides.length;
	}
	// The first backdrop is the largest thing on the page, and a CSS background is only
	// discovered after the stylesheet resolves. Naming it here lets the browser start
	// the download while it is still parsing the document.
	const backdropOf = (anime: any) => {
		const banner = anime?.banner_image;
		const mobile =
			tmdb(banner, 'w780') ||
			anime?.cover_image?.extra_large ||
			hires(anime?.cover_image?.large) ||
			'';
		return { mobile, desktop: tmdb(banner, 'w1280') || mobile };
	};

	const firstBackdrop = $derived.by(() => backdropOf(slides[0]));
	// The carousel turns itself after a few seconds, and a backdrop that is only fetched
	// when it fades in becomes the LCP element at whatever moment it finishes loading.
	// The second slide is warmed at low priority so the crossfade has something to show.
	const warmBackdrops = $derived(slides.slice(1, 3).map(backdropOf));

	const currentTrailer = $derived(
		slides[index]?.trailer?.id ? slides[index].trailer : trailers[slides[index]?.anime_id ?? '']
	);

	$effect(() => {
		if (!playingTrailer || !trailerFrame) return;
		let cancelled = false;
		// Some trailers are region-locked or embedding-disabled, and YouTube then paints
		// its own error page inside the frame instead of firing onError. If the player has
		// not reached playing or buffering shortly after boot, treat it as unplayable
		// rather than leaving that page behind our copy. A player that has not even been
		// built yet gets one reprieve, because the IFrame API may still be downloading.
		let watchdog: ReturnType<typeof setTimeout> | undefined;
		const watch = (reprieves: number) => {
			watchdog = setTimeout(() => {
				if (cancelled) return;
				if (!ytPlayer) {
					if (reprieves > 0) return watch(reprieves - 1);
				}
				const state = ytPlayer?.getPlayerState?.();
				if (state === 1 || state === 3) return;
				cancelled = true;
				playingTrailer = false;
				toasts.push(
					'Trailer unavailable',
					'That trailer will not play here — moving to the next title.',
					'error'
				);
				goTo(index + 1);
			}, 3000);
		};
		watch(1);
		const boot = () => {
			const YT = (window as any).YT;
			if (!YT?.Player || cancelled || !trailerFrame) return;
			try {
				ytPlayer?.destroy?.();
				ytPlayer = new YT.Player(trailerFrame, {
					events: {
						onError: () => {
							cancelled = true;
							playingTrailer = false;
							toasts.push(
								'Trailer unavailable',
								'That trailer will not play here — moving to the next title.',
								'error'
							);
							setTimeout(() => goTo(index + 1), 1500);
						},
						onStateChange: (event: any) => {
							if (event?.data === 0) goTo(index + 1);
						}
					}
				});
			} catch {}
		};
		if ((window as any).YT?.Player) boot();
		else if (!document.getElementById('youtube-iframe-api')) {
			const script = document.createElement('script');
			script.id = 'youtube-iframe-api';
			script.src = 'https://www.youtube.com/iframe_api';
			script.onload = boot;
			document.head.appendChild(script);
		} else {
			const timer = setInterval(() => {
				if ((window as any).YT?.Player) {
					clearInterval(timer);
					boot();
				}
			}, 200);
			return () => {
				clearInterval(timer);
				clearTimeout(watchdog);
			};
		}
		return () => {
			clearTimeout(watchdog);
			cancelled = true;
			ytPlayer?.destroy?.();
			ytPlayer = null;
		};
	});

	$effect(() => {
		if (!heroNode) return;
		const io = new IntersectionObserver(
			([entry]) => (heroVisible = entry?.isIntersecting ?? true),
			{ threshold: 0.05 }
		);
		io.observe(heroNode);
		return () => io.disconnect();
	});

	$effect(() => {
		index;
		zoomDone = false;
		if (!heroVisible) return;
		const timer = setTimeout(() => (zoomDone = true), 5000);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		const slide = slides[index];
		if (!slide?.anime_id || slide?.trailer?.id || trailers[slide.anime_id]) return;
		let live = true;
		fetch(`/api/v1/anime/${encodeURIComponent(slide.anime_id)}/trailer`)
			.then((res) => (res.ok ? res.json() : null))
			.then((body) => {
				if (live && body?.trailer?.id) trailers = { ...trailers, [slide.anime_id]: body.trailer };
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	});

	$effect(() => {
		const slide = slides[index];
		if (advanceTimer) clearTimeout(advanceTimer);
		// A trailer that is region-blocked paints YouTube's "Video unavailable" card
		// across the banner, and the player script is heavier than the artwork it hides,
		// so it is something the visitor asks for rather than a default.
		playingTrailer = Boolean(
			trailerRequested && heroVisible && currentTrailer?.site === 'youtube' && currentTrailer?.id
		);
		if (!heroVisible || slides.length < 2) return;
		advanceTimer = setTimeout(() => goTo(index + 1), playingTrailer ? 180_000 : 10_000);
		return () => {
			if (advanceTimer) clearTimeout(advanceTimer);
		};
	});

	// Left-button drag, the way the reference carousel moves: the picture takes the
	// grab cursor, a pull of an eighth of the width turns one slide, and a drag that
	// ends over a link swallows the click so pulling never opens WATCH NOW.
	let dragging = $state(false);
	let startX = 0;
	let moved = false;

	const grab = (e: PointerEvent) => {
		if (e.button !== 0) return;
		if ((e.target as HTMLElement).closest('a,button')) return;
		dragging = true;
		moved = false;
		startX = e.clientX;
	};

	const pull = (e: PointerEvent) => {
		if (!dragging) return;
		if (Math.abs(e.clientX - startX) > 6) moved = true;
	};

	const release = (e: PointerEvent, cancel = false) => {
		if (!dragging) return;
		dragging = false;
		const dx = e.clientX - startX;
		const width = (e.currentTarget as HTMLElement | null)?.clientWidth || 0;
		if (cancel || !moved || !width || Math.abs(dx) < 40 || slides.length < 2) return;
		const n = slides.length;
		goTo(dx < 0 ? index + 1 : index - 1);
	};

	const swallow = (e: MouseEvent) => {
		if (!moved) return;
		e.preventDefault();
		e.stopPropagation();
		moved = false;
	};

	// A hero backdrop is a full-bleed picture behind a dark scrim; `original` was a
	// 670 kB JPEG for a 1440 px slot. The size token is the only thing that changes.
	let wide = $state(true);
	onMount(() => {
		const mq = window.matchMedia('(min-width: 1024px)');
		wide = mq.matches;
		const onChange = () => (wide = mq.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

	const backdrop = (slide: AnimeCardData | undefined) =>
		tmdb(slide?.banner_image, wide ? 'w1280' : 'w780') ||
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
		// Two slides, not three: the next one is the only direction the carousel moves on
		// its own, and a third backdrop is another megabyte on a phone.
		return i === index || i === (index + 1) % n;
	};
</script>

<svelte:head>
	{#if firstBackdrop.desktop}
		<link
			rel="preload"
			as="image"
			href={firstBackdrop.desktop}
			media="(min-width: 1024px)"
			fetchpriority="high"
		/>
		<link
			rel="preload"
			as="image"
			href={firstBackdrop.mobile}
			media="(max-width: 1023px)"
			fetchpriority="high"
		/>
	{/if}
	{#each warmBackdrops as backdrop (backdrop.desktop)}
		<link
			rel="preload"
			as="image"
			href={backdrop.desktop}
			media="(min-width: 1024px)"
			fetchpriority="low"
		/>
		<link
			rel="preload"
			as="image"
			href={backdrop.mobile}
			media="(max-width: 1023px)"
			fetchpriority="low"
		/>
	{/each}
</svelte:head>

<svelte:window
	onmessage={(e) => {
		let data: any = e.data;
		try {
			data = typeof data === 'string' ? JSON.parse(data) : data;
		} catch {
			return;
		}
		if (data?.event === 'onStateChange' && data?.info === 0) goTo(index + 1);
	}}
/>

{#if slides.length}
	<section class="mb-8">
		<div
			bind:this={heroNode}
			class="hero-surface sb-bleed relative flex min-h-[calc(62vh_/_var(--vz))] w-full touch-pan-y overflow-hidden select-none lg:min-h-[calc(70vh_/_var(--vz))]"
			class:is-dragging={dragging}
			onpointerdown={grab}
			onpointermove={pull}
			onpointerup={(e) => release(e)}
			onpointercancel={(e) => release(e, true)}
			onclickcapture={swallow}
			role="region"
			aria-label="Hero carousel"
			aria-roledescription="carousel"
		>
			{#each slides as anime, i}
				<div
					class="hero-art hero-art--desktop sb-bleed-layer absolute inset-0 bg-cover"
					class:is-active={i === index}
					style="--art: {warm(i) ? `url(${backdrop(anime)})` : 'none'}; opacity: {i === index
						? 1
						: 0}; transition: {settled ? 'opacity 700ms ease-in-out' : 'none'};"
					aria-hidden={i !== index}
				>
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
						? `url(${tmdb(anime.banner_image, 'w780') || anime.cover_image?.extra_large || hires(anime.cover_image?.large) || backdrop(anime)})`
						: 'none'}; opacity: {i === index ? 1 : 0}; transition: {settled
						? 'opacity 700ms ease-in-out'
						: 'none'};"
					aria-hidden="true"
				>
					<div class="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30"></div>
				</div>
			{/each}

			{#if playingTrailer && currentTrailer?.id}
				<iframe
					bind:this={trailerFrame}
					class="hero-trailer sb-bleed-layer absolute inset-0 z-0 h-full w-full border-0 object-cover"
					src={`https://www.youtube.com/embed/${currentTrailer?.id}?autoplay=1&mute=1&controls=0&modestbranding=1&playsinline=1&rel=0&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1&origin=https%3A%2F%2Fch.4kun.top`}
					title={`${titleOf(slides[index], ui.romajiTitles)} trailer`}
					allow="autoplay; encrypted-media; picture-in-picture"
					referrerpolicy="strict-origin-when-cross-origin"
					allowfullscreen
					onload={(e) => {
						const win = (e.currentTarget as HTMLIFrameElement).contentWindow;
						win?.postMessage(JSON.stringify({ event: 'listening', id: 'hero-trailer' }), '*');
						win?.postMessage(
							JSON.stringify({
								event: 'command',
								func: 'addEventListener',
								args: ['onStateChange']
							}),
							'*'
						);
					}}
				></iframe>
				<button
					type="button"
					class="animate-in fade-in-0 zoom-in-95 absolute top-24 right-4 z-30 flex size-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur transition duration-200 hover:border-white/60 hover:bg-black/70 sm:right-6"
					aria-pressed={!trailerMuted}
					aria-label={trailerMuted ? 'Unmute trailer' : 'Mute trailer'}
					title={trailerMuted ? 'Unmute trailer' : 'Mute trailer'}
					onclick={() => {
						trailerMuted = !trailerMuted;
						try {
							if (trailerMuted) ytPlayer?.mute();
							else ytPlayer?.unMute();
						} catch {
							/* player not ready yet; the next toggle re-applies the state */
						}
					}}
				>
					{#if trailerMuted}
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none"></path><line x1="16" y1="9" x2="22" y2="15"></line><line x1="22" y1="9" x2="16" y2="15"></line></svg>
					{:else}
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none"></path><path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M18.6 5.4a9 9 0 0 1 0 13.2"></path></svg>
					{/if}
				</button>
				<div
					class="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-black/70 via-black/10 to-transparent"
				></div>
			{/if}

			<div
				class="relative z-10 grid flex-1 px-6 pt-[calc(80px_+_1.5rem)] pb-6 sm:px-10 sm:pt-[calc(80px_+_2rem)] lg:px-16 lg:pb-16"
			>
				{#each slides as slide, i}
					<div
						class="col-start-1 row-start-1 w-full max-w-2xl self-end text-center sm:text-left"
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
							class="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start sm:gap-4 lg:gap-6"
						>
							{#if i === index && currentTrailer?.id && !playingTrailer}
								<button
									type="button"
									onclick={() => (trailerRequested = true)}
									aria-label={`Play the ${titleOf(slide, ui.romajiTitles)} trailer`}
									class="flex items-center gap-2 rounded-full border border-white/25 bg-black/40 px-3 py-2 text-xs font-bold tracking-wider whitespace-nowrap text-white/90 backdrop-blur transition hover:border-white/50 hover:text-white sm:px-4 sm:text-sm"
								>
									<span aria-hidden="true">▶</span> TRAILER
								</button>
							{/if}
							<button
								type="button"
								onclick={() => goto(`/watch/${slide.anime_id}`)}
								class="group relative flex -skew-x-12 items-center justify-center overflow-hidden bg-primary px-4 py-2 transition duration-300 hover:scale-105 hover:bg-primary/90 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] hover:shadow-primary/50 sm:px-8 sm:py-3"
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
									<span class="whitespace-nowrap">Watch Now</span>
								</div>
							</button>
							<button
								type="button"
								onclick={() => goto(`/anime/${slide.anime_id}`)}
								class="group relative flex -skew-x-12 items-center justify-center overflow-hidden border border-white/20 bg-black/60 px-4 py-2 transition duration-300 hover:scale-105 hover:border-primary/80 hover:bg-black/80 sm:px-8 sm:py-3"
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
									<span class="whitespace-nowrap">Details</span>
								</div>
							</button>
						</div>
					</div>
				{/each}
			</div>

			<div class="absolute top-20 right-4 z-40 flex gap-2">
				<button
					aria-label="Previous slide"
					{@attach controlGlass({})}
					class="rounded border border-white/10 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/80"
					onclick={() => goTo(index - 1)}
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
					{@attach controlGlass({})}
					class="rounded border border-white/10 bg-black/60 p-2 text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/80"
					onclick={() => goTo(index + 1)}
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
						onclick={() => goTo(i)}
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
	/* The picture is the draggable surface, so it carries the grab cursor; links and
           buttons keep the pointer cursor they set for themselves. */
	.hero-surface {
		cursor: grab;
	}
	.hero-surface.is-dragging {
		cursor: grabbing;
	}
	.hero-surface a,
	.hero-surface button {
		cursor: pointer;
	}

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
			background-position: center 25%;
			background-image: var(--art);
		}
	}
	.hero-trailer {
		left: 50%;
		top: 50%;
		width: max(100%, 177.78vh);
		height: max(100%, 56.25vw);
		transform: translate(-50%, -50%) scale(1.35);
		pointer-events: none;
	}
	.hero-art.is-active {
		animation: hero-zoom-out 5s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}
	@keyframes hero-zoom-out {
		from {
			transform: scale(1.08);
		}
		to {
			transform: scale(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.hero-art.is-active {
			animation: none;
		}
	}
</style>
