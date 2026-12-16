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

	const watching = $derived(
		(data.watching ?? []).filter((row: any) => !removed.includes(row.continueId))
	);

	const episodeRows = $derived(
		(data.latest ?? [])
			.map((anime: any, i: number) => ({ anime, episode: Math.max(1, (anime.episodes || 12) - (i % 3)) }))
			.filter((row: any) => lang === 'all' || (lang === 'sub' ? row.anime.subbed > 0 : row.anime.dubbed > 0))
	);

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

	<div class="grid grid-cols-1 gap-6 px-4 sm:px-6 md:grid-cols-12">
		<div class="space-y-8 md:col-span-8 xl:col-span-9">
			<NoticeBanner />

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="text-xl font-bold text-white sm:text-2xl">Continue Watching</h2>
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

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="text-xl font-bold text-white sm:text-2xl">Latest Episodes</h2>
					</div>
					<div class="flex items-center gap-0 sm:gap-4">
						<div class="flex items-center gap-1 text-sm font-medium">
							{#each ['all', 'sub', 'dub'] as name}
								<button
									class="rounded px-1 py-0.5 capitalize transition-colors sm:px-2 {lang === name ? 'text-primary' : 'text-gray-400 hover:text-white'}"
									onclick={() => (lang = name as any)}>{name}</button
								>
							{/each}
						</div>
						<div class="flex items-center gap-1">
							<button
								class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40"
								aria-label="Previous latest episodes"
								onclick={() => document.getElementById('latest-track')?.scrollBy({ left: -600, behavior: 'smooth' })}
							>
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="m15 18-6-6 6-6"></path></svg>
							</button>
							<button
								class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40"
								aria-label="Next latest episodes"
								onclick={() => document.getElementById('latest-track')?.scrollBy({ left: 600, behavior: 'smooth' })}
							>
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="m9 18 6-6-6-6"></path></svg>
							</button>
						</div>
					</div>
				</div>

				<div
					id="latest-track"
					class="-mx-4 grid auto-cols-[42%] grid-flow-col gap-4 overflow-x-auto px-4 pb-2 sm:auto-cols-[30%] md:auto-cols-[23%] lg:auto-cols-[18%] xl:auto-cols-[15.2%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
				>
					{#each episodeRows as row (row.anime.anime_id)}
						<div class="min-w-0">
							<a href="/watch/{row.anime.anime_id}?ep=latest" class="group block hover:-translate-y-1 transition-transform duration-200">
								<div class="relative mb-3 aspect-[3/4] w-full">
									<div class="absolute inset-0 overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
										<img
											src={row.anime.cover_image.large}
											alt={titleOf(row.anime, ui.romajiTitles)}
											class="h-full w-full object-cover"
											loading="lazy"
											decoding="async"
										/>
										<span class="absolute top-2 left-2 flex h-5 items-center gap-1.5 rounded-4xl border border-white/10 bg-black/80 px-1.5 text-[10px] font-medium text-white">
											<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-2.5 fill-amber-400 text-amber-400" aria-hidden="true"><use href="#pr-icon-star"></use></svg>
											{(row.anime.average_score / 10).toFixed(1)}
										</span>
										<div class="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
											<div class="h-full bg-primary" style="width:{25 + (row.episode % 5) * 12}%"></div>
										</div>
										<div class="absolute right-1.5 bottom-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">EP {row.episode}</div>
									</div>
								</div>
								<h3 class="line-clamp-1 text-[13px] leading-snug font-medium text-zinc-200 transition-colors group-hover:text-primary">
									{titleOf(row.anime, ui.romajiTitles)}
								</h3>
								<p class="mt-0.5 truncate text-[12px] text-muted-foreground">{row.anime.format}· {duration(row.anime)}m</p>
							</a>
						</div>
					{/each}
				</div>
			</section>

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="text-xl font-bold text-white sm:text-2xl">New on Site</h2>
					</div>
					<a href="/search?sort=newest" class="text-sm font-medium text-gray-400 transition-colors hover:text-white">View all →</a>
				</div>
				<div class="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6">
					{#each data.fresh ?? [] as anime (anime.anime_id)}
						<AnimeCard {anime} genres />
					{/each}
				</div>
			</section>

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="text-xl font-bold text-white sm:text-2xl">Upcoming</h2>
					</div>
					<a href="/search?status=NOT_YET_RELEASED" class="text-sm font-medium text-gray-400 transition-colors hover:text-white">View all →</a>
				</div>
				<div class="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-6">
					{#each data.upcoming ?? [] as anime (anime.anime_id)}
						<AnimeCard {anime} />
					{/each}
				</div>
			</section>
		</div>

		<div class="hidden space-y-6 md:col-span-4 md:block xl:col-span-3">
			<TopTrending initial={data.trending ?? []} />

			<ScheduleWidget days={data.schedule ?? []} />

			<section>
				<div class="mb-4 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="text-lg font-bold text-white">Top Posts</h2>
					</div>
					<a href="/community" class="text-xs font-medium text-gray-400 transition-colors hover:text-white">View more →</a>
				</div>
				<div class="space-y-3">
					{#each (data.posts ?? []).slice(0, 5) as item (item.id)}
						<a href="/community/{item.slug}" class="block rounded-lg border border-white/5 bg-white/[0.02] p-3 transition-colors hover:border-white/10 hover:bg-white/[0.04]">
							<h3 class="line-clamp-2 text-sm font-semibold text-zinc-100">{item.title}</h3>
							<div class="mt-2 flex items-center gap-3 text-[11px] text-zinc-500">
								<span class="text-primary">▲ {item.votes}</span>
								<span>{item.comments} comments</span>
								<span class="ml-auto">{item.time}</span>
							</div>
						</a>
					{/each}
				</div>
			</section>
		</div>
	</div>
</div>
