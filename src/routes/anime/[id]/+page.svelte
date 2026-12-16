<script lang="ts">
	import { page } from '$app/state';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import CommentsSection from '$lib/components/CommentsSection.svelte';
	import { titleOf, post } from '$lib/api';
	import { ui, toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const anime = $derived(data.anime);
	const title = $derived(anime ? titleOf(anime, ui.romajiTitles) : '');

	let tab = $state<'episodes' | 'details'>('episodes');
	let expand = $state(false);
	let myRating = $state(0);

	const description = $derived(String(anime?.description ?? '').replace(/<[^>]+>/g, ''));

	async function rate(value: number) {
		myRating = value;
		try {
			await post(`/api/v1/anime/${anime.anime_id}/rate`, { rating: value });
			toasts.push('Rated', `${title} rated ${value}/10.`, 'success');
		} catch {
			toasts.push('Rating', 'Could not save your rating.', 'error');
		}
	}
</script>

<svelte:head>
	<title>{title} — Re:ANIME</title>
	<meta name="description" content={description.slice(0, 180)} />
	<meta property="og:type" content="video.tv_show" />
	<meta property="og:title" content={title} />
	<meta property="og:image" content={anime?.cover_image?.extra_large} />
</svelte:head>

{#if anime}
	<div class="relative">
		<div class="relative h-[42vh] min-h-[280px] w-full overflow-hidden">
			<div
				class="absolute inset-0 bg-cover bg-[center_25%]"
				style="background-image:url({anime.banner_image || anime.cover_image.extra_large})"
				aria-hidden="true"
			></div>
			<div class="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30"></div>
			<div class="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-transparent"></div>
		</div>

		<div class="relative -mt-48 px-4 sm:px-6 lg:px-8">
			<div class="flex flex-col gap-6 md:flex-row">
				<div class="mx-auto w-40 shrink-0 md:mx-0 md:w-52">
					<div class="aspect-[2/3] overflow-hidden rounded-xl border border-white/10 shadow-2xl">
						<img src={anime.cover_image.extra_large} alt={title} class="h-full w-full object-cover" />
					</div>
				</div>

				<div class="min-w-0 flex-1 text-white">
					<div class="mb-2 flex flex-wrap items-center gap-2 text-xs">
						{#each anime.genres ?? [] as genre}
							<a href="/search?genre={genre}" class="rounded border border-primary/40 bg-primary/10 px-2 py-0.5 font-semibold text-primary transition-colors hover:bg-primary/20">{genre}</a>
						{/each}
					</div>

					<h1 class="text-2xl leading-tight font-black sm:text-4xl">{title}</h1>
					{#if anime.title.english && anime.title.english !== title}
						<p class="mt-1 text-sm text-zinc-400">{anime.title.english}</p>
					{/if}

					<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-300">
						<span class="flex items-center gap-1 font-bold text-amber-400">
							<svg viewBox="0 0 24 24" fill="currentColor" class="size-4" aria-hidden="true"><use href="#pr-icon-star"></use></svg>
							{(anime.average_score / 10).toFixed(1)}
						</span>
						<span>{anime.format}</span>
						<span>{anime.episodes || '?'} episodes</span>
						<span>{anime.duration || 24}m</span>
						<span>{anime.season} {anime.season_year}</span>
						<span class="rounded border border-white/15 px-1.5 py-0.5 text-xs uppercase">{anime.rating.split(' ')[0]}</span>
						<span class="text-primary">{anime.status.replaceAll('_', ' ').toLowerCase()}</span>
					</div>

					<p class="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-300 {expand ? '' : 'line-clamp-4'}">
						{description}
					</p>
					{#if description.length > 320}
						<button class="mt-1 text-xs font-semibold text-primary hover:underline" onclick={() => (expand = !expand)}>
							{expand ? 'Show less' : 'Read more'}
						</button>
					{/if}

					<div class="mt-5 flex flex-wrap items-center gap-3">
						<a
							href="/watch/{anime.anime_id}?ep=1"
							class="group relative flex -skew-x-12 items-center gap-2 overflow-hidden bg-primary px-6 py-3 text-xs font-black tracking-[0.2em] text-black uppercase transition hover:scale-105"
						>
							<span class="skew-x-12 flex items-center gap-2">
								<svg viewBox="0 0 24 24" fill="currentColor" class="size-4" aria-hidden="true"><use href="#pr-icon-play"></use></svg>
								Watch Now
							</span>
						</a>

						<div class="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5" role="group" aria-label="Rate this anime">
							{#each Array(10) as _, i}
								<button
									aria-label="Rate {i + 1} out of 10"
									class="p-0.5 transition-transform hover:scale-125"
									onclick={() => rate(i + 1)}
								>
									<svg viewBox="0 0 24 24" fill={i < myRating ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.5" class="size-4 {i < myRating ? 'text-amber-400' : 'text-zinc-600'}" aria-hidden="true"><use href="#pr-icon-star"></use></svg>
								</button>
							{/each}
						</div>
					</div>
				</div>
			</div>

			<div class="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
				<div class="lg:col-span-2">
					<div class="mb-4 flex items-center gap-2 border-b border-white/5">
						{#each [['episodes', 'Episodes'], ['details', 'Details']] as [key, label]}
							<button
								class="-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors {tab === key
									? 'border-primary text-primary'
									: 'border-transparent text-zinc-400 hover:text-white'}"
								onclick={() => (tab = key as any)}>{label}</button
							>
						{/each}
					</div>

					{#if tab === 'episodes'}
						<div class="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
							{#each data.episodes ?? [] as ep (ep.episode_id)}
								<a
									href="/watch/{anime.anime_id}?ep={ep.number}"
									class="flex flex-col items-center justify-center rounded-lg border border-white/5 bg-white/[0.03] py-3 text-sm font-semibold text-zinc-300 transition-colors hover:border-primary/60 hover:bg-primary/10 hover:text-white"
								>
									{ep.number}
								</a>
							{/each}
						</div>
					{:else}
						<dl class="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
							{#each [['Format', anime.format], ['Episodes', anime.episodes], ['Episode length', `${anime.duration || 24} min`], ['Status', anime.status.replaceAll('_', ' ').toLowerCase()], ['Season', `${anime.season} ${anime.season_year}`], ['Rating', anime.rating], ['Source', anime.source], ['Country', anime.country]] as [label, value]}
								<div class="flex justify-between gap-4 border-b border-white/5 py-1.5">
									<dt class="text-zinc-500">{label}</dt>
									<dd class="text-right text-zinc-200 capitalize">{value ?? '—'}</dd>
								</div>
							{/each}
						</dl>
						{#if anime.studios?.length}
							<p class="mt-4 text-sm text-zinc-400">Studio: <span class="text-zinc-200">{anime.studios.join(', ')}</span></p>
						{/if}
					{/if}
				</div>

				<div class="space-y-6">
					<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4">
						<h2 class="mb-3 flex items-center gap-2 text-sm font-bold text-white">
							<span class="h-4 w-1 rounded-full bg-primary"></span> Ratings
						</h2>
						{#each data.rating?.distribution ?? [] as row}
							<div class="mb-1.5 flex items-center gap-2 text-xs">
								<span class="w-6 text-zinc-500">{row.stars}★</span>
								<div class="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
									<div class="h-full bg-primary" style="width:{Math.min(100, (row.count / (data.rating.total || 1)) * 100)}%"></div>
								</div>
								<span class="w-10 text-right tabular-nums text-zinc-500">{row.count}</span>
							</div>
						{/each}
					</section>

					<section>
						<h2 class="mb-3 flex items-center gap-2 text-sm font-bold text-white">
							<span class="h-4 w-1 rounded-full bg-primary"></span> Recommendations
						</h2>
						<div class="grid grid-cols-3 gap-3">
							{#each (data.recommendations ?? []).slice(0, 6) as rec (rec.anime_id)}
								<AnimeCard anime={rec} />
							{/each}
						</div>
					</section>
				</div>
			</div>

			<div class="mt-10">
				<CommentsSection targetType="anime" targetId={anime.anime_id} />
			</div>
		</div>
	</div>
{/if}
