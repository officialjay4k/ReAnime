<script lang="ts">
	import { page } from '$app/state';
	import Hero from '$lib/components/Hero.svelte';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import ScheduleWidget from '$lib/components/ScheduleWidget.svelte';
	import NoticeBanner from '$lib/components/NoticeBanner.svelte';
	import TopTrending from '$lib/components/TopTrending.svelte';
	import { titleOf } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);

	let removed = $state<string[]>([]);
	let lang = $state<'all' | 'sub' | 'dub'>('all');
	let latestPage = $state(0);
	let freshPage = $state(0);
	let upcomingPage = $state(0);
	const freshRows = $derived((data.fresh ?? []).slice(freshPage * 12, freshPage * 12 + 12));
	const upcomingRows = $derived((data.upcoming ?? []).slice(upcomingPage * 12, upcomingPage * 12 + 12));
	const freshHasMore = $derived((data.fresh?.length ?? 0) > (freshPage + 1) * 12);
	const upcomingHasMore = $derived((data.upcoming?.length ?? 0) > (upcomingPage + 1) * 12);

	const watching = $derived(
		(data.watching ?? []).filter((row: any) => !removed.includes(row.continueId))
	);

	const episodeRows = $derived(
		(data.latest ?? [])
			.map((anime: any, i: number) => ({ anime, episode: Math.max(1, (anime.episodes || 12) - (i % 3)) }))
			.filter((row: any) => lang === 'all' || (lang === 'sub' ? row.anime.subbed > 0 : row.anime.dubbed > 0))
	);
	const LATEST_PER_PAGE = 12;
	const latestMaxPage = $derived(Math.max(0, Math.ceil(episodeRows.length / LATEST_PER_PAGE) - 1));
	const latestPageRows = $derived(
		episodeRows.slice(latestPage * LATEST_PER_PAGE, latestPage * LATEST_PER_PAGE + LATEST_PER_PAGE)
	);
	const minutes = (anime: any) => Number.parseInt(String(anime?.duration ?? ''), 10) || 24;
	const ratingOf = (anime: any) => String(anime?.rating ?? '').split(' - ')[0] || 'PG-13';
	const totalEps = (anime: any, episode: number) => anime?.episodes || episode || 12;
	const subCount = (anime: any, episode: number) => (anime?.subbed > 0 ? totalEps(anime, episode) : 0);
	const dubCount = (anime: any, episode: number) =>
		anime?.dubbed > 0 ? Math.max(1, Math.round(totalEps(anime, episode) * 0.7)) : 0;

	async function removeContinue(id: string) {
		removed = [...removed, id];
		await fetch(`/api/v1/watch/progress?id=${id}`, { method: 'DELETE' }).catch(() => {});
	}

	const clock = (seconds: number) =>
		`${Math.floor((seconds ?? 0) / 60)}:${String(Math.floor((seconds ?? 0) % 60)).padStart(2, '0')}`;

	const duration = (anime: any) => anime.duration || 24;
</script>

<svelte:head>
	<title>Re:ANIME — Home</title>
	<meta
		name="description"
		content="Watch free anime online in HD. Stream the latest seasonal hits, classic series, and everything in between — with no ads, no clutter, just anime."
	/>
</svelte:head>

<div class="-mt-16 text-white">
	<h1 class="sr-only">Watch the latest anime episodes free on Re:ANIME</h1>

	<Hero slides={data.hero ?? []} />

	<div class="grid grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-12">
		<div class="space-y-8 md:col-span-8 xl:col-span-9">
			<NoticeBanner />

			{#if page.data.progress && page.data.progress.length}
			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">Continue Watching</h2>
					</div>
					<a href="/continue-watching" class="text-sm font-medium text-gray-400 transition-colors hover:text-white">View all →</a>
				</div>

				{#if watching.length}
					<div class="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						{#each watching as row (row.continueId)}
							<div class="w-[48%] shrink-0 sm:w-[48%] md:w-1/3 lg:w-1/4">
								<a
									href="/watch/{row.animeId}?ep={row.episodeId}&lang={row.language}&server={row.server}"
									class="group/cw relative block select-none"
								>
									<div class="relative aspect-video overflow-hidden rounded-md">
										<img
											loading="lazy"
											decoding="async"
											src={row.anime?.cover_image?.large || row.anime?.banner_image || ''}
											class="h-full w-full transform object-cover transition-transform duration-300 group-hover/cw:scale-105"
											alt={row.anime ? titleOf(row.anime, ui.romajiTitles) : ''}
										/>
										<div class="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity duration-300 group-hover/cw:opacity-100">
											<span class="rounded-full bg-white p-2 shadow-md" aria-hidden="true">
												<svg class="h-6 w-6 text-gray-800" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>
											</span>
										</div>
										<div class="absolute top-2 left-2 rounded bg-black/70 px-2 py-1 text-sm text-white">EP {row.episodeId}</div>
										<button
											type="button"
											class="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white opacity-0 transition-opacity group-hover/cw:opacity-100"
											aria-label="Remove from continue watching"
											onclick={(e) => {
												e.preventDefault();
												e.stopPropagation();
												removeContinue(row.continueId);
											}}
										>
											<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5" aria-hidden="true"><use href="#pr-icon-x"></use></svg>
										</button>
										<div class="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
											<div class="h-full bg-primary" style="width:{Math.min(100, row.progress ?? 0)}%"></div>
										</div>
									</div>
									<div class="mt-2">
										<h3 class="line-clamp-1 text-sm font-medium text-zinc-200 transition-colors group-hover/cw:text-primary">
											{row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId}
										</h3>
										<p class="mt-0.5 text-[11px] text-zinc-500">
											{clock(row.currentTime)} / {clock(row.duration)} · {row.language}
										</p>
									</div>
								</a>
							</div>
						{/each}
					</div>
				{:else}
					<p class="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-sm text-zinc-500">
						Nothing in progress. Pick something from <a class="text-primary hover:underline" href="/search">search</a> and it shows up here.
					</p>
				{/if}
			</section>
			{/if}

			<section>
                                <div class="mb-5 flex items-center justify-between">
                                        <div class="flex items-center gap-3">
                                                <div class="h-6 w-1 rounded-full bg-primary"></div>
                                                <h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">Latest Episodes</h2>
                                        </div>
                                        <div class="flex items-center gap-0 sm:gap-4">
                                                <div class="flex items-center gap-1 text-sm font-medium">
                                                        {#each ['all', 'sub', 'dub'] as name}
                                                                <button
                                                                        class="rounded px-1 py-0.5 capitalize transition-colors sm:px-2 {lang === name ? 'text-primary' : 'text-gray-400 hover:text-white'}"
                                                                        onclick={() => {
                                                                                lang = name as any;
                                                                                latestPage = 0;
                                                                        }}>{name}</button
                                                                >
                                                        {/each}
                                                </div>
                                                <div class="flex items-center gap-1">
                                                        <button
                                                                class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
                                                                aria-label="Previous latest episodes"
                                                                disabled={latestPage === 0}
                                                                onclick={() => (latestPage = Math.max(0, latestPage - 1))}
                                                        >
                                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="m15 18-6-6 6-6"></path></svg>
                                                        </button>
                                                        <button
                                                                class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
                                                                aria-label="Next latest episodes"
                                                                disabled={latestPage >= latestMaxPage}
                                                                onclick={() => (latestPage = Math.min(latestMaxPage, latestPage + 1))}
                                                        >
                                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="m9 18 6-6-6-6"></path></svg>
                                                        </button>
                                                </div>
                                        </div>
                                </div>

                                <div class="relative">
                                        <div class="select-none grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6 transition-opacity duration-500 opacity-100 c-1744olk">
                                                {#each latestPageRows as row (row.anime.anime_id)}
                                                        <a href="/watch/{row.anime.anime_id}?ep=latest" class="group block transition-transform duration-200 hover:-translate-y-1">
                                                                <div class="relative mb-3 aspect-[3/4] w-full">
                                                                        <div class="absolute inset-0 overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
                                                                                <img
                                                                                        src={row.anime.cover_image.large}
                                                                                        alt={titleOf(row.anime, ui.romajiTitles)}
                                                                                        class="h-full w-full object-cover opacity-0 transition-opacity duration-300"
                                                                                        loading="lazy"
                                                                                        decoding="async"
                                                                                        onload={(event) => event.currentTarget.classList.replace('opacity-0', 'opacity-100')}
                                                                                />

                                                                                <div class="absolute top-1.5 right-1.5 z-30 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-hover:opacity-100">
                                                                                        <button class="flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black/90" aria-label="Manage Watchlist">
                                                                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><use href="#pr-icon-plus"></use></svg>
                                                                                        </button>
                                                                                </div>

                                                                                <span class="absolute top-2 left-2 flex h-5 items-center gap-1.5 rounded-4xl border border-white/10 bg-black/80 px-1.5 text-[10px] font-medium text-white">
                                                                                        <div class="flex items-center gap-1 border-r border-white/10 pr-1.5">
                                                                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-2.5 fill-amber-400 text-amber-400" aria-hidden="true"><use href="#pr-icon-star"></use></svg>
                                                                                                <span class="translate-y-[0.5px] leading-none tabular-nums">{(row.anime.average_score / 10).toFixed(1)}</span>
                                                                                        </div>
                                                                                        <span class="translate-y-[0.5px] leading-none text-zinc-300 uppercase">{ratingOf(row.anime)}</span>
                                                                                </span>

                                                                                <div class="absolute bottom-1.5 left-1.5 flex transition-[bottom]">
                                                                                        <span class="flex h-5 items-center gap-1.5 rounded border border-white/20 bg-black/90 px-1.5 text-[9px] font-medium text-white">
                                                                                                <div class="flex items-center gap-1" title="Subbed Episodes">
                                                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 text-zinc-300" aria-hidden="true"><use href="#pr-icon-subtitles"></use></svg>
                                                                                                        <span class="translate-y-[1px] leading-none tabular-nums">{subCount(row.anime, row.episode)}</span>
                                                                                                </div>
                                                                                                <span class="text-white/20">/</span>
                                                                                                <div class="flex items-center gap-1" title="Dubbed Episodes">
                                                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 text-zinc-300" aria-hidden="true"><use href="#pr-icon-mic"></use></svg>
                                                                                                        <span class="translate-y-[1px] leading-none tabular-nums">{dubCount(row.anime, row.episode)}</span>
                                                                                                </div>
                                                                                                <span class="text-white/20">/</span>
                                                                                                <div class="flex items-center gap-1" title="Total Episodes">
                                                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 text-zinc-300" aria-hidden="true"><use href="#pr-icon-list-video"></use></svg>
                                                                                                        <span class="translate-y-[1px] leading-none tabular-nums">{totalEps(row.anime, row.episode)}</span>
                                                                                                </div>
                                                                                        </span>
                                                                                </div>

                                                                                <div class="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                                                                                        <div class="flex size-12 scale-80 items-center justify-center rounded-full bg-white/90 text-black transition-transform duration-200 group-hover:scale-100">
                                                                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5 fill-current" aria-hidden="true"><use href="#pr-icon-play"></use></svg>
                                                                                        </div>
                                                                                </div>
                                                                        </div>
                                                                </div>
                                                                <div class="px-0.5">
                                                                        <div class="flex items-center gap-2">
                                                                                <span class="size-1.5 shrink-0 rounded-full bg-green-500"></span>
                                                                                <div class="min-w-0 flex-1 overflow-hidden">
                                                                                        <h3 class="py-1 text-[13px] font-medium whitespace-nowrap text-white truncate">{titleOf(row.anime, ui.romajiTitles)}</h3>
                                                                                </div>
                                                                        </div>
                                                                        <div class="mt-0.5 flex items-center justify-between gap-2">
                                                                                <p class="min-w-0 truncate text-[12px] text-muted-foreground">{row.anime.format}· {minutes(row.anime)}m</p>
                                                                        </div>
                                                                </div>
                                                        </a>
                                                {/each}
                                        </div>
                                </div>
                        </section>

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">New on Site</h2>
					</div>
					<div class="flex items-center gap-1">
	<button
		class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
		aria-label="Previous new on site"
		disabled={freshPage === 0}
		onclick={() => (freshPage = Math.max(0, freshPage - 1))}
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-left size-4"><path d="m15 18-6-6 6-6"></path></svg>
	</button>
	<button
		class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
		aria-label="Next new on site"
		disabled={!freshHasMore}
		onclick={() => (freshPage = Math.min(Math.max(0, Math.ceil((data.fresh?.length ?? 0) / 12) - 1), freshPage + 1))}
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-right size-4"><path d="m9 18 6-6-6-6"></path></svg>
	</button>
</div>
				</div>
				<div class="select-none grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6 transition-opacity duration-500 opacity-100 c-1744olk">
					{#each freshRows as anime (anime.anime_id)}
						<AnimeCard {anime} genres />
					{/each}
				</div>
			</section>

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">Upcoming</h2>
					</div>
					<div class="flex items-center gap-1">
	<button
		class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
		aria-label="Previous upcoming"
		disabled={upcomingPage === 0}
		onclick={() => (upcomingPage = Math.max(0, upcomingPage - 1))}
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-left size-4"><path d="m15 18-6-6 6-6"></path></svg>
	</button>
	<button
		class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
		aria-label="Next upcoming"
		disabled={!upcomingHasMore}
		onclick={() => (upcomingPage = Math.min(Math.max(0, Math.ceil((data.upcoming?.length ?? 0) / 12) - 1), upcomingPage + 1))}
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-right size-4"><path d="m9 18 6-6-6-6"></path></svg>
	</button>
</div>
				</div>
				<div class="select-none grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6 transition-opacity duration-500 opacity-100 c-1744olk">
					{#each upcomingRows as anime (anime.anime_id)}
						<AnimeCard {anime} />
					{/each}
				</div>
			</section>
		</div>

		<div class="hidden space-y-6 md:col-span-4 md:block xl:col-span-3">
			<TopTrending initial={data.trending ?? []} />

			<ScheduleWidget days={data.schedule ?? []} />

			<section class="hud-panel c-1asbupe">
						<span class="hud-corner hud-corner-tl c-1asbupe" aria-hidden="true"></span>
						<span class="hud-corner hud-corner-br c-1asbupe" aria-hidden="true"></span>
						<span class="hud-vents c-1asbupe" aria-hidden="true"></span>
						<div class="relative z-[1]">
							<div class="w-full text-white">
								<div class="posts-head flex items-end justify-between c-g475fm">
									<h2 class="pb-3 text-xl font-bold tracking-tight text-white/90">Top Posts</h2>
									<a href="/community" class="view-more pb-3 c-g475fm" aria-label="View more posts">View more <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-right size-3.5 shrink-0"><path d="m9 18 6-6-6-6"></path></svg></a>
								</div>
								<div class="flex flex-col gap-3">
									{#each (data.posts ?? []).slice(0, 6) as item, i (item.id)}
										<article class="post-item c-g475fm">
											<a class="post-enter block c-g475fm" href="/community/{item.slug}" style="animation-delay: {i * 45}ms">
												<div class="post-top c-g475fm">
													<div class="post-head c-g475fm">
														<span class="flex min-w-0 items-center gap-1.5"><span class="post-tag c-g475fm">{item.category}</span></span>
														<span class="post-stats c-g475fm">
															<span class="post-stat c-g475fm"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-arrow-big-up size-3.5"><path d="M9 19a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-6a1 1 0 0 1 1-1h3.293a.707.707 0 0 0 .5-1.207l-7.086-7.086a1 1 0 0 0-1.414 0l-7.086 7.086a.707.707 0 0 0 .5 1.207H8a1 1 0 0 1 1 1z"></path></svg> {item.votes}</span>
															<span class="post-stat c-g475fm"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-message-square size-3"><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"></path></svg> {item.comments}</span>
														</span>
													</div>
													<h3 class="post-title c-g475fm">{item.title}</h3>
													<p class="post-excerpt c-g475fm">{item.content}</p>
												</div>
												<div class="post-host c-g475fm">
													<div class="relative size-6 shrink-0">
														{#if item.author_avatar}
															<img class="size-full rounded-full border border-white/10 bg-zinc-800 object-cover" loading="lazy" decoding="async" src={item.author_avatar} alt={item.author} />
														{:else}
															<span class="flex size-full items-center justify-center rounded-full border border-white/10 bg-zinc-800 text-[10px] font-bold text-gray-400">{item.author.slice(0, 2).toUpperCase()}</span>
														{/if}
													</div>
													<div class="post-host-txt c-g475fm">
														<span class="post-host-name c-g475fm"><span class="min-w-0 truncate">{item.author}</span></span>
														<span class="post-host-sub c-g475fm">u/{item.author} · {item.time}</span>
													</div>
												</div>
											</a>
										</article>
									{/each}
								</div>
							</div>
						</div>
					</section>
		</div>
	</div>
</div>
