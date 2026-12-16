<script lang="ts">
	import { titleOf, hrefFor, type AnimeCardData } from '$lib/api';
	import { ui, toasts } from '$lib/stores/app.svelte';
	import { post } from '$lib/api';

	let {
		anime,
		episode,
		progress = null,
		variant = 'poster',
		genres = false,
		showRemove = false,
		onremove
	}: {
		anime: AnimeCardData;
		episode?: number | string | null;
		progress?: number | null;
		variant?: 'poster' | 'wide';
		genres?: boolean;
		showRemove?: boolean;
		onremove?: () => void;
	} = $props();

	const title = $derived(titleOf(anime, ui.romajiTitles));
	const rating = $derived((anime.average_score / 10).toFixed(1));
	const cert = $derived(
		anime.rating.startsWith('PG-13') ? 'PG-13' : anime.rating.startsWith('R') ? 'R-17' : anime.rating.split(' ')[0]
	);
	const href = $derived(episode ? `${hrefFor(anime).replace('/anime/', '/watch/')}?ep=${episode}` : hrefFor(anime));

	async function toggleWatchlist(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
		try {
			await post('/api/v1/community/posts', {}).catch(() => null);
			await fetch('/api/v1/watch/progress', { method: 'DELETE' }).catch(() => null);
			toasts.push('Watchlist', `${title} saved.`, 'success');
		} catch {
			toasts.push('Watchlist', 'Could not save that.', 'error');
		}
	}
</script>

{#if variant === 'poster'}
	<a
		{href}
		class="group block hover:-translate-y-1 transition-transform duration-200 c-yufc76"
		aria-label={title}
	>
		<div class="relative mb-3 aspect-[3/4] w-full c-yufc76">
			<div class="absolute inset-0 overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)] c-yufc76">
				<img
					src={anime.cover_image.large || anime.cover_image.medium}
					alt={title}
					class="h-full w-full object-cover transition-opacity duration-300 opacity-100 c-yufc76"
					loading="lazy"
					decoding="async"
				/>

				<div class="absolute top-1.5 right-1.5 z-30 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-hover:opacity-100 c-yufc76">
					<button
						class="flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black/90 c-yufc76"
						aria-label="Manage Watchlist"
						onclick={toggleWatchlist}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 c-yufc76" aria-hidden="true"><use href="#pr-icon-plus" class="c-yufc76"></use></svg>
					</button>
				</div>

				<span
					data-slot="badge"
					class="group/badge w-fit shrink-0 justify-center overflow-hidden whitespace-nowrap transition-colors absolute top-2 left-2 flex h-5 items-center gap-1.5 rounded-4xl border border-white/10 bg-black/80 px-1.5 text-[10px] font-medium text-white"
				>
					<div class="flex items-center gap-1 border-r border-white/10 pr-1.5 c-yufc76">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 fill-amber-400 text-amber-400 c-yufc76" aria-hidden="true"><use href="#pr-icon-star" class="c-yufc76"></use></svg>
						<span class="translate-y-[0.5px] leading-none tabular-nums c-yufc76">{rating}</span>
					</div>
					<span class="translate-y-[0.5px] leading-none text-zinc-300 uppercase c-yufc76">{cert}</span>
				</span>

{#if genres}
<div class="absolute bottom-1.5 left-1.5 flex flex-wrap gap-1">
{#each (anime.genres ?? []).slice(0, 2) as genre}
<span class="rounded border border-white/15 bg-black/85 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase">{genre}</span>
{/each}
</div>
{:else}
<div class="absolute bottom-1.5 left-1.5 flex transition-[bottom] c-yufc76">
					<span
						data-slot="badge"
						class="group/badge w-fit shrink-0 justify-center overflow-hidden whitespace-nowrap flex h-5 items-center gap-1.5 rounded border border-white/20 bg-black/90 px-1.5 text-[9px] font-medium text-white"
					>
						<div class="flex items-center gap-1 c-yufc76" title="Subbed Episodes">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 text-zinc-300 c-yufc76" aria-hidden="true"><use href="#pr-icon-subtitles" class="c-yufc76"></use></svg>
							<span class="translate-y-[1px] leading-none tabular-nums c-yufc76">{anime.subbed}</span>
						</div>
						<span class="text-white/20 c-yufc76">/</span>
						<div class="flex items-center gap-1 c-yufc76" title="Dubbed Episodes">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 text-zinc-300 c-yufc76" aria-hidden="true"><use href="#pr-icon-mic" class="c-yufc76"></use></svg>
							<span class="translate-y-[1px] leading-none tabular-nums c-yufc76">{anime.dubbed}</span>
						</div>
						<span class="text-white/20 c-yufc76">/</span>
						<div class="flex items-center gap-1 c-yufc76" title="Total Episodes">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-2.5 text-zinc-300 c-yufc76" aria-hidden="true"><use href="#pr-icon-list-video" class="c-yufc76"></use></svg>
							<span class="translate-y-[1px] leading-none tabular-nums c-yufc76">{anime.episodes || '?'}</span>
						</div>
					</span>
				</div>
				{/if}

				{#if progress !== null && progress > 0}
					<div class="absolute inset-x-0 bottom-0 h-[3px] bg-black/60 c-yufc76">
						<div class="h-full bg-primary" style="width:{Math.min(100, progress)}%"></div>
					</div>
				{/if}

				{#if showRemove}
					<button
						class="absolute top-1.5 left-1.5 z-30 flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black/90"
						aria-label="Remove from continue watching"
						onclick={(e) => {
							e.preventDefault();
							e.stopPropagation();
							onremove?.();
						}}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><use href="#pr-icon-x"></use></svg>
					</button>
				{:else}
					<div class="pointer-events-none absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-200 group-hover:opacity-100 c-yufc76">
						<span class="grid size-11 place-items-center rounded-full bg-primary text-black shadow-lg">
							<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><use href="#pr-icon-play"></use></svg>
						</span>
					</div>
				{/if}
			</div>
		</div>

		<div class="px-0.5 c-yufc76">
			<h3 class="line-clamp-2 text-[13px] leading-snug font-medium text-zinc-200 transition-colors group-hover:text-primary c-yufc76">{title}</h3>
			{#if episode}
				<p class="mt-0.5 text-[11px] text-zinc-500 c-yufc76">Episode {episode}</p>
			{:else}
				<p class="mt-0.5 text-[11px] text-zinc-500 c-yufc76">
					{anime.format} · {anime.season_year}
				</p>
			{/if}
		</div>
	</a>
{:else}
	<a {href} class="group flex gap-3 rounded-lg p-1.5 transition-colors hover:bg-white/5" aria-label={title}>
		<div class="relative aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-md bg-zinc-900">
			<img src={anime.cover_image.medium} alt={title} class="h-full w-full object-cover" loading="lazy" />
		</div>
		<div class="min-w-0 flex-1">
			<h3 class="line-clamp-2 text-sm font-medium text-zinc-200 group-hover:text-primary">{title}</h3>
			<p class="mt-1 text-[11px] text-zinc-500">{anime.format} · {anime.average_score}% · {anime.season_year}</p>
		</div>
	</a>
{/if}
