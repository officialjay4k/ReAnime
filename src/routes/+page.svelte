<script lang="ts">
	import { xmas } from '$lib/stores/xmas.svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { fieldGlass } from '$lib/glass';
	import { glass } from 'svelte-liquid-glass';

	// The landing page is the signed-out front door: static copy, copied as
	// served, with a live typeahead that mirrors the search endpoint.

	onMount(() => {
		const input = document.getElementById('landing-search-input') as HTMLInputElement | null;
		const form = input?.closest('form');
		if (!input || !form) return;

		const wrap = form.parentElement as HTMLElement;
		const panel = document.createElement('div');
		panel.className =
			'lg-frost absolute top-full right-0 left-0 z-50 mt-2 hidden overflow-hidden rounded-xl border border-white/10 bg-[#0a0a0a]/95 shadow-2xl shadow-black/60 backdrop-blur-xl';
		wrap.appendChild(panel);
		// A DOM-built panel cannot use {@attach}; the attachment is a plain
		// function, so it is invoked directly on the element.
		glass({ material: 'tinted', radius: 12, thickness: 14, ior: 1.58, blur: 5, dispersion: 0.12, tint: 'rgba(7, 8, 12, 0.42)' })(panel);

		let timer: ReturnType<typeof setTimeout> | undefined;
		let seq = 0;

		const close = () => {
			panel.classList.add('hidden');
			panel.innerHTML = '';
		};

		const render = (rows: any[], query: string) => {
			if (!rows.length) {
				panel.innerHTML = `<div class="px-4 py-3 text-sm text-zinc-500">No results for “${query.replace(/[<>&]/g, '')}”</div>`;
				panel.classList.remove('hidden');
				return;
			}
			panel.innerHTML =
				rows
					.map((r: any) => {
						const title = r.title?.english || r.title?.romaji || r.title?.native || '';
						const cover = r.cover_image?.medium || r.cover_image?.large || '';
						const meta = [r.format, r.season_year || ''].filter(Boolean).join(' · ');
						return `<a href="/anime/${r.anime_id}" class="flex items-center gap-3 px-3 py-2 transition hover:bg-white/5">
						<span class="h-12 w-9 shrink-0 overflow-hidden rounded bg-zinc-900">${cover ? `<img src="${cover}" alt="" class="h-full w-full object-cover" loading="eager" />` : ''}</span>
						<span class="min-w-0 flex-1"><span class="block truncate text-sm text-white">${title.replace(/[<>&]/g, '')}</span><span class="block text-[11px] text-zinc-500">${meta}</span></span>
					</a>`;
					})
					.join('') +
				`<a href="/search?q=${encodeURIComponent(query)}" class="block border-t border-white/5 px-4 py-2.5 text-center text-xs font-semibold tracking-wide text-primary uppercase hover:bg-white/5">See all results</a>`;
			panel.classList.remove('hidden');
		};

		const lookup = async (value: string) => {
			const mine = ++seq;
			try {
				const res = await fetch(`/api/v1/search?q=${encodeURIComponent(value)}&limit=6`);
				if (!res.ok) return close();
				const data = await res.json();
				if (mine === seq && input.value.trim() === value) render(data.results ?? [], value);
			} catch {
				close();
			}
		};

		const onInput = () => {
			const value = input.value.trim();
			clearTimeout(timer);
			if (value.length < 2) return close();
			timer = setTimeout(() => lookup(value), 180);
		};

		const onSubmit = (e: Event) => {
			e.preventDefault();
			const value = input.value.trim();
			goto(value ? `/search?q=${encodeURIComponent(value)}` : '/search');
		};

		const onDocClick = (e: MouseEvent) => {
			if (!wrap.contains(e.target as Node)) close();
		};

		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') close();
			if (e.key === 'ArrowDown') {
				const first = panel.querySelector('a');
				if (first) {
					e.preventDefault();
					(first as HTMLElement).focus();
				}
			}
		};

		input.addEventListener('input', onInput);
		input.addEventListener('keydown', onKey);
		form.addEventListener('submit', onSubmit);
		document.addEventListener('click', onDocClick);
		return () => {
			input.removeEventListener('input', onInput);
			input.removeEventListener('keydown', onKey);
			form.removeEventListener('submit', onSubmit);
			document.removeEventListener('click', onDocClick);
			panel.remove();
		};
	});
</script>

<svelte:head>
	<title>Re:ANIME — Stream Anime Free Online</title>
	<meta
		name="description"
		content="Watch free anime online in HD. Stream the latest seasonal hits, classic series, and everything in between — with no ads, no clutter, just anime."
	/>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Re:ANIME" />
	<meta property="og:title" content="Re:ANIME — Stream Anime Free Online" />
	<meta
		property="og:description"
		content="Watch free anime online in HD. Stream the latest seasonal hits, classic series, and everything in between — with no ads, no clutter, just anime."
	/>
	<meta property="og:image" content="/og.png" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<div
	class="relative flex min-h-screen flex-col overflow-hidden bg-[#050505] font-sans text-zinc-400 selection:bg-primary/30 selection:text-white c-w9o47p"
>
	<main
		class="relative z-[100] mx-auto mt-[calc(8vh_/_var(--vz))] flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-6 pt-24 pb-16 c-w9o47p"
	>
		<div
			class="animate-fade-in pointer-events-none absolute inset-0 z-[-1] opacity-30 select-none md:opacity-40 c-w9o47p"
			style="mask-image: radial-gradient(ellipse at center, black 0%, transparent 75%); -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 75%);"
		>
			<img
				src="/collage-blur.webp"
				alt=""
				fetchpriority="high"
				class="h-full w-full scale-110 object-cover blur-[15px] md:blur-[20px] c-w9o47p"
			/>
			<div class="absolute inset-0 bg-[#050505]/40 md:bg-[#050505]/30 c-w9o47p"></div>
		</div>
		<picture class="only-plain c-w9o47p"
			><source
				srcset="/logo-480-c.webp"
				type="image/webp"
				class="c-w9o47p"
			/>
			<img
				src="/logo-480-c.png"
				alt="Re:ANIME Logo"
				width="480"
				height="174"
				class="animate-fade-in mb-8 h-12 w-auto md:h-16 lg:h-20 c-w9o47p"
			/></picture
		>
		<picture class="only-xmas c-w9o47p"
			><source
				srcset="/logo-xmas-480-c.webp"
				type="image/webp"
				class="c-w9o47p"
			/>
			<img
				src="/logo-xmas-480-c.png"
				alt=""
					aria-hidden="true"
				width="480"
				height="174"
				class="animate-fade-in mb-8 h-12 w-auto md:h-16 lg:h-20 c-w9o47p"
			/></picture
		>
		<h1
			class="animate-slide-up mb-8 text-center text-3xl font-medium text-white md:text-4xl c-w9o47p"
			style="animation-delay: 0.1s;"
		>
			Watch Free Anime Online
		</h1>
		<div
			class="animate-slide-up relative z-50 mb-6 w-full c-w9o47p"
			style="animation-delay: 0.15s;"
		>
			<form class="xmas-caps relative w-full c-w9o47p">
				<div
					{@attach fieldGlass({})} class="search-container relative flex items-center overflow-hidden rounded-xl border border-white/10 bg-black/50 shadow-2xl shadow-black/50 backdrop-blur-xl transition focus-within:border-white/30 focus-within:bg-black/70 c-w9o47p"
				>
					<div class="pl-4 text-zinc-500 c-w9o47p">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="20"
							height="20"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="lucide-icon lucide lucide-search"
							><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg
						>
					</div>
					<input
						type="text"
						id="landing-search-input"
						value=""
						placeholder="Search anime"
						class="w-full border-none bg-transparent py-4 pr-28 pl-3 text-base text-white shadow-none placeholder:text-zinc-600 focus:ring-0 focus:outline-none c-w9o47p"
						autocomplete="off"
					/>
					<button
						type="submit"
						data-xcap
						class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-2 rounded bg-primary px-4 py-2 text-sm font-semibold text-black transition hover:brightness-110 c-w9o47p"
						>Filter <svg
							xmlns="http://www.w3.org/2000/svg"
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="lucide-icon lucide lucide-funnel"
							><path
								d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"
							></path></svg
						></button
					>
				</div>
			</form>
		</div>
		<div
			class="animate-slide-up mb-8 max-w-lg text-center text-[13px] leading-relaxed text-zinc-400 c-w9o47p"
			style="animation-delay: 0.2s;"
		>
			Suggestion: <a
				href="/search?q=One Piece"
				class="ml-1 inline-block transition-colors hover:text-primary c-w9o47p"
				>One Piece
			</a><a
				href="/search?q=Solo Leveling"
				class="ml-1 inline-block transition-colors hover:text-primary c-w9o47p"
				>Solo Leveling
			</a><a
				href="/search?q=Jujutsu Kaisen"
				class="ml-1 inline-block transition-colors hover:text-primary c-w9o47p"
				>Jujutsu Kaisen
			</a><a
				href="/search?q=Oshi No Ko"
				class="ml-1 inline-block transition-colors hover:text-primary c-w9o47p"
				>Oshi No Ko
			</a><a
				href="/search?q=Mashle"
				class="ml-1 inline-block transition-colors hover:text-primary c-w9o47p">Mashle</a
			>
		</div>
		<div
			class="xmas-caps animate-slide-up flex w-full flex-row items-center justify-center gap-2.5 px-2 sm:gap-4 c-w9o47p"
			style="animation-delay: 0.25s;"
		>
			<a
				href="/home"
				data-xcap
				class="flex max-w-[160px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-3 text-sm font-semibold whitespace-nowrap text-black shadow-[0_0_15px_rgba(var(--primary-rgb),0.2)] transition hover:scale-102 active:scale-95 sm:max-w-none sm:flex-none sm:gap-2 sm:px-8 sm:py-3.5 sm:text-base c-w9o47p"
				><svg
					xmlns="http://www.w3.org/2000/svg"
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="currentColor"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="lucide-icon lucide lucide-play ml-[-2px] shrink-0"
					><path
						d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"
					></path></svg
				> Watch now</a
			>
			<a
				href="/schedule"
				data-xcap
				class="flex max-w-[160px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-3 text-sm font-semibold whitespace-nowrap text-white transition hover:scale-102 hover:border-white/20 hover:bg-white/5 active:scale-95 sm:max-w-none sm:flex-none sm:gap-2.5 sm:px-8 sm:py-3.5 sm:text-base c-w9o47p"
				><svg
					xmlns="http://www.w3.org/2000/svg"
					width="16"
					height="16"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="lucide-icon lucide lucide-calendar shrink-0 text-zinc-400"
					><path d="M8 2v4"></path><path d="M16 2v4"></path><rect
						width="18"
						height="18"
						x="3"
						y="4"
						rx="2"
					></rect><path d="M3 10h18"></path></svg
				> <span class="hidden sm:inline c-w9o47p">View Schedule</span>
				<span class="sm:hidden c-w9o47p">Schedule</span></a
			>
		</div>
	</main>
	<section
		class="animate-slide-up relative z-10 mx-auto w-full max-w-5xl px-6 py-16 lg:py-24 c-w9o47p"
		style="animation-delay: 0.3s;"
	>
		<div class="grid items-center gap-16 md:grid-cols-[1fr_1fr] lg:gap-24 c-w9o47p">
			<div class="c-w9o47p">
				<h2 class="mb-4 text-xs font-black tracking-[0.3em] text-primary uppercase c-w9o47p">
					About ReAnime
				</h2>
				<p class="mb-8 text-2xl leading-tight font-light text-white lg:text-3xl c-w9o47p">
					A quiet, high-performance portal that <span class="font-medium text-primary c-w9o47p"
						>respects the medium</span
					> and the viewer.
				</p>
				<p class="mb-5 text-sm leading-relaxed text-zinc-400 c-w9o47p">
					Anime is more than entertainment — it's a gateway to worlds full of emotion, creativity,
					and storytelling. From intense battles to unforgettable romantic moments, anime has become
					essential for millions of fans worldwide.
				</p>
				<p class="text-sm leading-relaxed text-zinc-400 c-w9o47p">
					ReAnime was built because the Internet has become too loud. Anime sites have become a
					minefield of ads, pop-ups, and clutter. We don't want your data. We don't want your
					attention for anything other than the show you came to watch.
				</p>
			</div>
			<div class="relative mx-auto h-[360px] w-full max-w-[300px] md:ml-auto md:h-[420px] c-w9o47p">
				<div
					class="absolute top-0 right-0 aspect-[3/4] w-[55%] overflow-hidden rounded-xl border border-white/5 shadow-2xl shadow-black/60 c-w9o47p"
					style="transform: rotate(4deg);"
				>
					<img
						src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-ELSYx3yMPcKM.jpg"
						alt=""
						class="h-full w-full object-cover c-w9o47p"
						loading="eager"
					/>
				</div>
				<div
					class="absolute bottom-0 left-0 aspect-[3/4] w-[55%] overflow-hidden rounded-xl border border-white/5 shadow-2xl shadow-black/60 c-w9o47p"
					style="transform: rotate(-5deg);"
				>
					<img
						src="https://image.tmdb.org/t/p/w780/94GLmulA9qVGsuo9kLpVKi01E2Z.jpg"
						alt=""
						class="h-full w-full object-cover c-w9o47p"
						loading="eager"
					/>
				</div>
				<div
					class="absolute top-1/2 left-1/2 z-10 aspect-[3/4] w-[50%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-primary/30 shadow-2xl shadow-black/80 c-w9o47p"
				>
					<img
						src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx195604-tSZcfKbVqSEG.jpg"
						alt=""
						class="h-full w-full object-cover c-w9o47p"
						loading="eager"
					/>
				</div>
				<div class="absolute top-4 left-4 h-2 w-2 rounded-full bg-primary c-w9o47p"></div>
				<div class="absolute right-4 bottom-4 h-2 w-2 rounded-full bg-primary/60 c-w9o47p"></div>
			</div>
		</div>
	</section>
	<section
		class="animate-slide-up relative z-10 mx-auto w-full max-w-5xl px-6 py-16 lg:py-24 c-w9o47p"
		style="animation-delay: 0.4s;"
	>
		<div class="grid items-center gap-16 md:grid-cols-[1fr_1fr] lg:gap-24 c-w9o47p">
			<div
				class="relative order-2 mx-auto flex h-[380px] w-full items-center justify-center md:order-1 md:h-[460px] c-w9o47p"
			>
				<div
					class="absolute inset-0 rounded-full bg-primary/20 opacity-60 blur-[80px] c-w9o47p"
				></div>
				<div
					class="absolute z-20 h-[300px] w-[180px] overflow-hidden rounded-[2rem] border border-white/10 shadow-2xl shadow-black/80 transition-transform duration-500 hover:scale-105 md:h-[360px] md:w-[220px] c-w9o47p"
				>
					<img
						src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/b207329-6VPeZIDfF4Sr.png"
						alt=""
						class="h-full w-full object-cover c-w9o47p"
						loading="eager"
					/>
				</div>
				<div
					class="absolute top-[5%] left-4 z-10 h-[170px] w-[130px] overflow-hidden rounded-2xl border border-white/10 opacity-80 shadow-xl transition-transform duration-500 hover:scale-105 hover:opacity-100 md:-left-4 c-w9o47p"
					style="transform: rotate(-12deg);"
				>
					<img
						src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx97940-fyh8o7gNbha0.png"
						alt=""
						class="h-full w-full object-cover c-w9o47p"
						loading="eager"
					/>
				</div>
				<div
					class="absolute right-4 bottom-[5%] z-30 h-[110px] w-[150px] overflow-hidden rounded-2xl border border-white/10 opacity-90 shadow-xl transition-transform duration-500 hover:scale-105 hover:opacity-100 md:-right-4 c-w9o47p"
					style="transform: rotate(8deg);"
				>
					<img
						src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1735-kGfVm0YqCPcu.png"
						alt=""
						class="h-full w-full object-cover c-w9o47p"
						loading="eager"
					/>
				</div>
				<div
					class="absolute top-[20%] -right-4 z-40 flex items-center gap-3 rounded-2xl border border-white/20 bg-black/60 p-4 shadow-2xl backdrop-blur-xl md:-right-12 c-w9o47p"
				>
					<div
						class="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-primary c-w9o47p"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="18"
							height="18"
							viewBox="0 0 24 24"
							fill="currentColor"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="lucide-icon lucide lucide-star"
							><path
								d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"
							></path></svg
						>
					</div>
					<div class="c-w9o47p">
						<div class="mb-0.5 text-xs font-medium text-zinc-400 c-w9o47p">Top Rated</div>
						<div class="text-sm font-bold text-white c-w9o47p">1080p Quality</div>
					</div>
				</div>
			</div>
			<div class="order-1 md:order-2 c-w9o47p">
				<h2 class="mb-4 text-xs font-black tracking-[0.3em] text-primary uppercase c-w9o47p">
					Why ReAnime?
				</h2>
				<p class="mb-10 text-2xl leading-tight font-light text-white lg:text-3xl c-w9o47p">
					Engineered for <span class="font-medium text-primary c-w9o47p">performance</span> and pure enjoyment.
				</p>
				<div class="grid gap-6 c-w9o47p">
					<div class="group flex gap-4 c-w9o47p">
						<div
							class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary c-w9o47p"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-zap"
								><path
									d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"
								></path></svg
							>
						</div>
						<div class="c-w9o47p">
							<h3 class="mb-1 font-medium text-white c-w9o47p">AV1 Support</h3>
							<p class="text-sm leading-relaxed text-zinc-500 c-w9o47p">
								We will let you choose AV1 streaming when available on compatible devices.
							</p>
						</div>
					</div>
					<div class="group flex gap-4 c-w9o47p">
						<div
							class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary c-w9o47p"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-shield"
								><path
									d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
								></path></svg
							>
						</div>
						<div class="c-w9o47p">
							<h3 class="mb-1 font-medium text-white c-w9o47p">Secure Stream</h3>
							<p class="text-sm leading-relaxed text-zinc-500 c-w9o47p">
								No ad trackers. Optional AniList sync with client-side encrypted tokens.
							</p>
						</div>
					</div>
					<div class="group flex gap-4 c-w9o47p">
						<div
							class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary c-w9o47p"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-hash"
								><line x1="4" x2="20" y1="9" y2="9"></line><line x1="4" x2="20" y1="15" y2="15"
								></line><line x1="10" x2="8" y1="3" y2="21"></line><line
									x1="16"
									x2="14"
									y1="3"
									y2="21"
								></line></svg
							>
						</div>
						<div class="c-w9o47p">
							<h3 class="mb-1 font-medium text-white c-w9o47p">Deep Index</h3>
							<p class="text-sm leading-relaxed text-zinc-500 c-w9o47p">
								Complete catalog from 1970 onwards with rich, accurate metadata.
							</p>
						</div>
					</div>
					<div class="group flex gap-4 c-w9o47p">
						<div
							class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary c-w9o47p"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-tv"
								><path d="m17 2-5 5-5-5"></path><rect width="20" height="15" x="2" y="7" rx="2"
								></rect></svg
							>
						</div>
						<div class="c-w9o47p">
							<h3 class="mb-1 font-medium text-white c-w9o47p">HD Quality</h3>
							<p class="text-sm leading-relaxed text-zinc-500 c-w9o47p">
								Stream in pristine 1080p with minimal buffering on any device, anywhere.
							</p>
						</div>
					</div>
				</div>
			</div>
		</div>
	</section>
	<section
		class="animate-slide-up relative z-10 mx-auto w-full max-w-5xl px-6 py-16 lg:py-24 c-w9o47p"
		style="animation-delay: 0.5s;"
	>
		<div class="grid items-center gap-16 md:grid-cols-[1fr_1fr] lg:gap-24 c-w9o47p">
			<div class="c-w9o47p">
				<h2 class="mb-4 text-xs font-black tracking-[0.3em] text-primary uppercase c-w9o47p">
					Infinite Library
				</h2>
				<p class="mb-8 text-2xl leading-tight font-light text-white lg:text-3xl c-w9o47p">
					Every genre, every era. <span class="font-medium text-primary c-w9o47p"
						>All in one place.</span
					>
				</p>
				<p class="mb-8 text-sm leading-relaxed text-zinc-400 c-w9o47p">
					Whether you're looking for the latest seasonal hits airing right now in Japan, or a
					nostalgic classic from the 90s, our deep index has you covered. Everything is meticulously
					organized with rich metadata and instant streaming availability.
				</p>
				<a
					href="/search"
					class="group inline-flex items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-primary c-w9o47p"
					>Explore the Catalog <svg
						xmlns="http://www.w3.org/2000/svg"
						width="16"
						height="16"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						class="lucide-icon lucide lucide-arrow-right transition-transform group-hover:translate-x-1"
						><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg
					></a
				>

				<!-- Crawler-only language row: the reference hides it the same way. -->
				<div style="display:none">
					<a href="/">en</a><a href="/it/">it</a><a href="/si/">si</a>
				</div>
			</div>
			<div
				class="relative mx-auto h-[360px] w-full overflow-hidden rounded-3xl border border-white/5 bg-[#0a0a0a]/30 shadow-2xl md:h-[420px] c-w9o47p"
			>
				<div
					class="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#050505] via-transparent to-[#050505] c-w9o47p"
				></div>
				<div
					class="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#050505] via-transparent to-transparent opacity-50 c-w9o47p"
				></div>
				<div
					class="pointer-events-none absolute top-1/2 left-1/2 flex w-[160%] -translate-x-1/2 -translate-y-1/2 rotate-[-12deg] justify-center gap-3 md:gap-4 c-w9o47p"
				>
					<div class="flex -translate-y-12 flex-col gap-3 md:gap-4 c-w9o47p">
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-ELSYx3yMPcKM.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-40 grayscale md:h-[180px] md:w-[130px] c-w9o47p"
						/>
						<img
							src="https://image.tmdb.org/t/p/w780/94GLmulA9qVGsuo9kLpVKi01E2Z.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-70 md:h-[180px] md:w-[130px] c-w9o47p"
						/>
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx195604-tSZcfKbVqSEG.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-40 grayscale md:h-[180px] md:w-[130px] c-w9o47p"
						/>
					</div>
					<div class="flex translate-y-8 flex-col gap-3 md:gap-4 c-w9o47p">
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/b207329-6VPeZIDfF4Sr.png"
							alt=""
							class="h-[170px] w-[120px] rounded-xl object-cover shadow-2xl md:h-[220px] md:w-[160px] c-w9o47p"
						/>
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx97940-fyh8o7gNbha0.png"
							alt=""
							class="z-20 h-[170px] w-[120px] rounded-xl border border-primary/30 object-cover shadow-[0_0_40px_rgba(var(--primary-rgb),0.3)] md:h-[220px] md:w-[160px] c-w9o47p"
						/>
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1735-kGfVm0YqCPcu.png"
							alt=""
							class="h-[170px] w-[120px] rounded-xl object-cover shadow-2xl md:h-[220px] md:w-[160px] c-w9o47p"
						/>
					</div>
					<div class="flex -translate-y-4 flex-col gap-3 md:gap-4 c-w9o47p">
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx269-d2GmRkJbMopq.png"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-60 md:h-[180px] md:w-[130px] c-w9o47p"
						/>
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx195516-MJpUZlOberqH.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-80 md:h-[180px] md:w-[130px] c-w9o47p"
						/>
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx198727-BL0JTpg0G8tq.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-40 grayscale md:h-[180px] md:w-[130px] c-w9o47p"
						/>
					</div>
					<div class="flex translate-y-12 flex-col gap-3 md:gap-4 c-w9o47p">
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx11061-y5gsT1hoHuHw.png"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-30 grayscale md:h-[180px] md:w-[130px] c-w9o47p"
						/>
						<img
							src="https://image.tmdb.org/t/p/w780/hqRb1wyIVsaMukZElPBUXoJPqrR.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-50 md:h-[180px] md:w-[130px] c-w9o47p"
						/>
						<img
							src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx180136-gtMTCRlOD4OE.jpg"
							alt=""
							class="h-[140px] w-[100px] rounded-xl object-cover opacity-30 grayscale md:h-[180px] md:w-[130px] c-w9o47p"
						/>
					</div>
				</div>
			</div>
		</div>
	</section>
</div>
