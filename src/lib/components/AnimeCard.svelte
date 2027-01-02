<script lang="ts">
	import { controlGlass } from '$lib/glass';
	import { titleOf, hrefFor, post, get, getWatchlist, del, type AnimeCardData } from '$lib/api';
	import { ui, toasts } from '$lib/stores/app.svelte';
	import { coverSrcset, hires, posterFallback } from '$lib/img';
	import { session } from '$lib/stores/session.svelte';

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
		episode?: number | 'latest' | null;
		progress?: number | null;
		variant?: 'poster' | 'wide';
		genres?: boolean;
		showRemove?: boolean;
		onremove?: () => void;
	} = $props();

	const STATUSES = [
		['WATCHING', 'Watching'],
		['REWATCHING', 'Rewatching'],
		['PLANNING', 'Planning'],
		['COMPLETED', 'Completed'],
		['PAUSED', 'Paused'],
		['DROPPED', 'Dropped']
	] as const;
	const TEXT_COLOR: Record<string, string> = {
		WATCHING: 'text-primary',
		REWATCHING: 'text-sky-400',
		PLANNING: 'text-amber-500',
		COMPLETED: 'text-green-500',
		PAUSED: 'text-purple-500',
		DROPPED: 'text-red-500'
	};
	const BAR_COLOR: Record<string, string> = {
		WATCHING: 'bg-primary',
		REWATCHING: 'bg-sky-400',
		PLANNING: 'bg-amber-400',
		COMPLETED: 'bg-green-400',
		PAUSED: 'bg-purple-400',
		DROPPED: 'bg-red-500'
	};
	const ICONS: Record<string, string> = {
		WATCHING: '#pr-icon-play',
		REWATCHING: '#pr-icon-repeat',
		PLANNING: '#pr-icon-clock',
		COMPLETED: '#pr-icon-check',
		PAUSED: '#pr-icon-pause',
		DROPPED: '#pr-icon-x'
	};

	const title = $derived(titleOf(anime, ui.romajiTitles));
	const rating = $derived((anime.average_score / 10).toFixed(1));
	const rated = $derived(anime.average_score > 0);
	const cert = $derived(
		(anime.rating ?? '').startsWith('PG-13')
			? 'PG-13'
			: (anime.rating ?? '').startsWith('R')
				? 'R-17+'
				: (anime.rating ?? '').split(' ')[0]
	);
	const totalEps = $derived(Number(anime.episodes) || 0);
	const subEps = $derived(Number(anime.subbed) || 0);
	const dubEps = $derived(Number(anime.dubbed) || 0);
	// "latest" comes from the latest-aired rail: link the real episode number, no badge.
	const epNumber = $derived(
		typeof episode === 'number' ? episode : Number((anime as any).episode?.episode_number) || null
	);
	const href = $derived(
		epNumber ? `${hrefFor(anime).replace('/anime/', '/watch/')}?ep=${epNumber}` : hrefFor(anime)
	);
	const duration = $derived(formatDuration(anime.duration));
	// Two states only: green while a show is still airing, zinc otherwise.
	const airDot = $derived(
		/releasing|ongoing/i.test(anime.status ?? '') ? 'bg-green-500' : 'bg-zinc-500'
	);

	let flipped = $state(false);
	let animating = $state(false);
	let closeTimer: ReturnType<typeof setTimeout> | null = null;
	let status = $state<string | null>(null);
	let pending = $state<string | null>(null);
	let busy = $state(false);

	let titleEl = $state<HTMLElement | null>(null);
	let marquee = $state(false);
	let overflowPx = $state(0);
	let previewing = $state(false);
	let previewTimer: ReturnType<typeof setTimeout> | undefined;
	const previewId = $derived(String((anime as any)?.trailer?.id ?? ''));
	function startPreview() {
		measure();
		if (!previewId) return;
		clearTimeout(previewTimer);
		previewTimer = setTimeout(() => (previewing = true), 650);
	}
	function stopPreview() {
		clearTimeout(previewTimer);
		previewing = false;
		marquee = false;
	}

	function formatDuration(value: unknown): string {
		const text = String(value ?? '').trim();
		if (!text) return '';
		if (/[a-z]/i.test(text)) return text;
		const minutes = parseInt(text, 10);
		if (!Number.isFinite(minutes) || minutes <= 0) return '';
		const hours = Math.floor(minutes / 60);
		const rest = minutes % 60;
		if (hours === 0) return `${rest}m`;
		if (rest === 0) return `${hours}h`;
		return `${hours}h ${rest}m`;
	}

	function measure() {
		if (!titleEl) return;
		const over = titleEl.scrollWidth - titleEl.clientWidth;
		if (over > 0) {
			overflowPx = over;
			marquee = true;
		}
	}

	function openFlip(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
		if (!session.user) {
			ui.authTab = 'login';
			ui.authOpen = true;
			return;
		}
		animating = true;
		flipped = true;
	}

	function closeFlip() {
		flipped = false;
		closeTimer = setTimeout(() => {
			animating = false;
			closeTimer = null;
		}, 500);
	}

	let listMode = $state(false);
	let myLists = $state<{ listId: string; name: string; contains: boolean }[]>([]);
	let listsLoaded = $state(false);

	async function openLists(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
		listMode = !listMode;
		if (!listMode || listsLoaded) return;
		try {
			const res = await get<{ lists: typeof myLists }>(
				`/api/v1/lists?anime_id=${encodeURIComponent(anime.anime_id)}`
			);
			myLists = res.lists ?? [];
			listsLoaded = true;
		} catch {
			myLists = [];
		}
	}

	async function toggleList(listId: string, contains: boolean) {
		const query = `anime_id=${encodeURIComponent(anime.anime_id)}`;
		try {
			if (contains) await del(`/api/v1/lists/${encodeURIComponent(listId)}/items?${query}`);
			else
				await post(`/api/v1/lists/${encodeURIComponent(listId)}/items`, {
					anime_id: anime.anime_id
				});
			myLists = myLists.map((l) => (l.listId === listId ? { ...l, contains: !contains } : l));
		} catch {
			toasts.push('Lists', 'Could not update that list', 'error');
		}
	}

	async function choose(next: string) {
		if (status === next) return;
		const previous = status;
		pending = next;
		busy = true;
		status = next;
		try {
			await post('/api/v1/watchlist', { anime_id: anime.anime_id, status: next });
			toasts.push(
				'Watchlist',
				`Added to ${STATUSES.find(([key]) => key === next)?.[1] ?? next}`,
				'success'
			);
			closeFlip();
		} catch (err) {
			status = previous;
			toasts.push(
				'Watchlist',
				err instanceof Error ? err.message : 'Failed to update watchlist',
				'error'
			);
		} finally {
			busy = false;
			pending = null;
		}
	}

	$effect(() => {
		if (variant !== 'poster' || !session.ready || !session.user) return;
		let live = true;
		getWatchlist<{ watchlist: { anime_id: string; status: string }[] }>(
			String((session.user as any)?.id ?? (session.user as any)?.email ?? 'me')
		)
			.then((res) => {
				if (!live) return;
				const row = res.watchlist?.find((w) => w.anime_id === anime.anime_id);
				if (row) status = row.status.toUpperCase();
			})
			.catch(() => null);
		return () => {
			live = false;
			if (closeTimer) clearTimeout(closeTimer);
		};
	});
</script>

{#if variant === 'poster'}
	<a
		{href}
		class="group block max-w-[100vw] origin-bottom transform-gpu {flipped
			? ''
			: 'hover:-translate-y-1 hover:scale-[1.045]'} transition-transform duration-300"
		style={animating
			? 'display:block;width:100%;min-width:0;perspective:1000px'
			: 'display:block;width:100%;min-width:0'}
		onmouseenter={measure}
		onmouseleave={() => (marquee = false)}
		onclick={(e) => {
			if (flipped) {
				e.preventDefault();
				e.stopPropagation();
			}
		}}
	>
		<div
			class="relative mb-3 aspect-[3/4] w-full {animating
				? 'preserve-3d transition-transform duration-500'
				: ''} {flipped ? 'rotate-y-180' : ''}"
		>
			<div
				class="absolute inset-0 overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)] {animating
					? 'backface-hidden'
					: ''} {flipped ? 'pointer-events-none' : ''}"
			>
				<!-- A phone card is about 180 px wide and the 600 px PNG behind it can
				     be half a megabyte; the 230 px rendition is a third of that. -->
				<picture>
					<source media="(max-width: 640px)" srcset={hires(anime.cover_image.medium)} />
					<img
						src={hires(anime.cover_image.large)}
						srcset={coverSrcset(anime.cover_image)}
						sizes="(max-width: 480px) 46vw, (max-width: 768px) 31vw, (max-width: 1280px) 23vw, 200px"
						alt={title}
						class="card-img-zoom h-full w-full object-cover opacity-100 group-hover:blur-[3px] group-hover:brightness-90"
						loading="eager"
						fetchpriority="low"
						decoding="async"
						use:posterFallback={anime.cover_image.medium}
					/>
				</picture>

				{#if !showRemove}
					<div
						class="pointer-events-none absolute top-1.5 right-1.5 z-30 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-hover:opacity-100"
					>
						<button
							class="group/btn pointer-events-auto -m-2 flex size-11 items-center justify-center rounded-full"
							aria-label="Manage Watchlist"
							onclick={openFlip}
						>
							<span
								class="flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors group-hover/btn:bg-black/90"
							>
								{#if status}
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-3.5"
										aria-hidden="true"><use href="#pr-icon-pencil"></use></svg
									>
								{:else}
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-4"
										aria-hidden="true"><use href="#pr-icon-plus"></use></svg
									>
								{/if}
							</span></button
						>
					</div>
				{/if}

				{#if rated || cert}
					<span
						data-slot="badge"
						class="rounded-4xl border py-0.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:size-3! focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive group/badge w-fit shrink-0 justify-center overflow-hidden whitespace-nowrap transition-colors focus-visible:ring-[3px] [&>svg]:pointer-events-none [a]:hover:bg-primary/80 absolute top-2 left-2 flex h-5 items-center gap-1.5 border-white/10 bg-black/80 px-1.5 text-[10px] font-medium text-white"
					>
						{#if rated}
							<div class="flex items-center gap-1 border-r border-white/10">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									class="size-2.5 fill-amber-400 text-amber-400"
									aria-hidden="true"><use href="#pr-icon-star"></use></svg
								>
								<span class="translate-y-[0.5px] leading-none tabular-nums">{rating}</span>
							</div>
						{/if}
						{#if cert}
							<span class="translate-y-[0.5px] leading-none text-zinc-300 uppercase">{cert}</span>
						{/if}
					</span>
				{/if}

				{#if subEps || dubEps || totalEps}
					<div class="absolute bottom-1.5 left-1.5 flex transition-[bottom]">
						<span
							data-slot="badge"
							class="border py-0.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:size-3! focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive group/badge w-fit shrink-0 justify-center overflow-hidden whitespace-nowrap transition-colors focus-visible:ring-[3px] [&>svg]:pointer-events-none [a]:hover:bg-primary/80 flex h-5 items-center gap-1.5 rounded border-white/20 bg-black/90 px-1.5 text-[9px] font-medium text-white"
						>
							{#if subEps}
								<div class="flex items-center gap-1" title="Subtitled episodes">
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-2.5 text-zinc-300"
										aria-hidden="true"><use href="#pr-icon-subtitles"></use></svg
									>
									<span class="translate-y-[1px] leading-none tabular-nums">{subEps}</span>
								</div>
							{/if}
							{#if dubEps}
								<span class="text-white/20">/</span>
								<div class="flex items-center gap-1" title="Dubbed episodes">
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-2.5 text-zinc-300"
										aria-hidden="true"><use href="#pr-icon-mic"></use></svg
									>
									<span class="translate-y-[1px] leading-none tabular-nums">{dubEps}</span>
								</div>
							{/if}
							{#if subEps || dubEps}
								<span class="text-white/20">/</span>
							{/if}
							<div class="flex items-center gap-1" title="Total episodes">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									class="size-2.5 text-zinc-300"
									aria-hidden="true"><use href="#pr-icon-list-video"></use></svg
								>
								<span class="translate-y-[1px] leading-none tabular-nums">{totalEps || '?'}</span>
							</div>
						</span>
					</div>
				{:else if genres}
					<div class="absolute bottom-1.5 left-1.5 flex flex-wrap gap-1">
						{#each (anime.genres ?? []).slice(0, 2) as genre}
							<span
								class="rounded border border-white/15 bg-black/85 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase"
								>{genre}</span
							>
						{/each}
					</div>
				{/if}

				{#if typeof episode === 'number'}
					<div
						class="absolute right-2 bottom-2 z-10 flex h-5 items-center rounded border border-white/10 bg-black/80 px-1.5 text-[10px] font-bold tracking-wider text-white uppercase"
					>
						<span class="leading-none">EP</span>
						<span class="ml-0.5 translate-y-[0.5px] leading-none tabular-nums">{episode}</span>
					</div>
				{/if}

				{#if progress !== null && progress > 0}
					<div class="absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
						<div
							class="h-full bg-red-600 transition-[width] duration-500"
							style="width:{Math.min(100, progress)}%"
						></div>
					</div>
				{/if}

				{#if showRemove}
					<button
						class="absolute top-1.5 right-1.5 z-30 flex size-7 items-center justify-center rounded-full bg-black/70 text-white opacity-100 transition-all hover:bg-black/90 sm:opacity-0 sm:group-hover:opacity-100"
						aria-label="Remove from list"
						onclick={(e) => {
							e.preventDefault();
							e.stopPropagation();
							onremove?.();
						}}
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							class="size-4"
							aria-hidden="true"><use href="#pr-icon-x"></use></svg
						>
					</button>
				{:else if !flipped}
					<div
						class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
					>
						<div
							{@attach controlGlass({ radius: 9999 })}
							class="flex size-12 scale-80 items-center justify-center rounded-full text-white transition-transform duration-200 group-hover:scale-100"
						>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								class="size-5 fill-current"
								aria-hidden="true"><use href="#pr-icon-play"></use></svg
							>
						</div>
					</div>
				{/if}
			</div>

			{#if animating}
				<div
					class="pointer-events-auto absolute inset-0 rotate-y-180 overflow-hidden rounded-lg bg-[#0d0d0d] backface-hidden"
				>
					{#if flipped}
						<div class="absolute inset-0 overflow-hidden rounded-lg">
							<img
								src={anime.cover_image.medium ?? anime.cover_image.large}
								alt=""
								class="h-full w-full scale-125 object-cover blur-2xl"
								aria-hidden="true"
							/>
							<div class="absolute inset-0 bg-black/80"></div>
						</div>
					{/if}
					<div class="relative flex h-full flex-col">
						<div class="flex items-center justify-between px-3 pt-3 pb-2">
							<span class="text-[9px] font-bold tracking-[0.15em] text-white/60 uppercase"
								>Add to list</span
							>
							<button
								class="flex size-5 items-center justify-center rounded-full bg-white/8 text-white/50 transition-colors hover:bg-white/15 hover:text-white"
								aria-label="Close"
								onclick={(e) => {
									e.preventDefault();
									e.stopPropagation();
									closeFlip();
								}}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									stroke-linecap="round"
									stroke-linejoin="round"
									class="size-3.5"
									aria-hidden="true"><use href="#pr-icon-x"></use></svg
								>
							</button>
						</div>
						<div class="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
							{#if !listMode}
								{#each STATUSES as [key, label]}
									{@const active = status === key}
									{@const loading = pending === key}
									<button
										class="relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors {loading ||
										active
											? 'bg-white/10 text-white'
											: 'text-white/50 hover:bg-white/5 hover:text-white/80'} {busy && !loading
											? 'pointer-events-none'
											: ''}"
										disabled={busy}
										onclick={(e) => {
											e.preventDefault();
											e.stopPropagation();
											choose(key);
										}}
									>
										{#if active && !loading}
											<span
												class="absolute top-1/2 left-0 h-3 w-0.5 -translate-y-1/2 rounded-full {BAR_COLOR[
													key
												]}"
											></span>
										{/if}
										{#if loading}
											<svg
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2.5"
												stroke-linecap="round"
												stroke-linejoin="round"
												class="size-3 shrink-0 animate-spin {TEXT_COLOR[key] ?? 'text-white/70'}"
												aria-hidden="true"><use href="#pr-icon-loader"></use></svg
											>
										{:else}
											<svg
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												class="size-3 shrink-0 {active ? TEXT_COLOR[key] : 'text-white/30'}"
												aria-hidden="true"><use href={ICONS[key]}></use></svg
											>
										{/if}
										<span class="flex-1 text-[11px] font-medium">{label}</span>
										{#if active && !loading}
											<svg
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2.5"
												stroke-linecap="round"
												stroke-linejoin="round"
												class="size-3 text-white/70"
												aria-hidden="true"><use href="#pr-icon-check"></use></svg
											>
										{/if}
									</button>
								{/each}
							{/if}
							<div class="mt-1 border-t border-white/10 pt-1">
								<button
									class="flex w-full items-center justify-center gap-1.5 rounded-md border border-white/10 py-1 text-[10px] font-semibold text-white/60 transition-colors hover:border-white/25 hover:text-white"
									onclick={openLists}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-3.5"
										aria-hidden="true"><use href="#pr-icon-list-video"></use></svg
									>
									{listMode ? 'Back to statuses' : 'Lists'}
								</button>
								{#if listMode}
									<div class="mt-1 rounded-md bg-black/40">
										{#each myLists as list, __key (list.listId + ':' + __key)}
											<button
												class="flex w-full items-center gap-1.5 px-2 py-1 text-left text-[10px] {list.contains
													? 'text-primary'
													: 'text-white/60 hover:text-white'}"
												onclick={(e) => {
													e.preventDefault();
													e.stopPropagation();
													toggleList(list.listId, list.contains);
												}}
											>
												<span
													class="size-2.5 shrink-0 rounded-sm border border-current {list.contains
														? 'bg-primary'
														: ''}"
												></span>
												<span class="truncate">{list.name}</span>
											</button>
										{:else}
											<p class="px-2 py-1 text-[10px] text-white/60">No lists yet</p>
										{/each}
									</div>
								{/if}
							</div>
						</div>
					</div>
				</div>
			{/if}
		</div>

		<div class="px-0.5">
			<div class="flex items-center gap-2">
				<span class="size-1.5 shrink-0 rounded-full {airDot}"></span>
				<div class="min-w-0 flex-1 overflow-hidden">
					<h3
						bind:this={titleEl}
						data-anime-title=""
						class="py-1 text-[13px] font-medium whitespace-nowrap text-white {marquee
							? 'marquee'
							: 'truncate'}"
						style="--overflow: -{overflowPx}px"
					>
						{title}
					</h3>
				</div>
			</div>
			<div class="mt-0.5 flex items-center justify-between gap-2">
				<p class="min-w-0 truncate text-[12px] text-muted-foreground">
					{anime.format}{duration ? ` · ${duration}` : ''}
				</p>
			</div>
		</div>
	</a>
{:else}
	<a
		{href}
		class="anime-wide group block w-[calc(50vw-24px)] shrink-0 overflow-hidden rounded-2xl p-0 transition-all duration-200 hover:-translate-y-1 sm:w-[380px]"
		onmouseenter={measure}
		onmouseleave={() => (marquee = false)}
	>
		<div class="wide-image relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900">
			<img
				src={anime.banner_image ||
					anime.cover_image.extra_large ||
					anime.cover_image.large ||
					anime.cover_image.medium}
				alt={title}
				class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
				loading="eager"
				fetchpriority="low"
				use:posterFallback={anime.cover_image.medium}
			/>
			<div
				class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent"
			></div>
			{#if anime.clearart}<img
					src={anime.clearart}
					alt=""
					class="pointer-events-none absolute bottom-2 left-2 z-20 max-h-14 max-w-[65%] object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
					loading="eager"
					fetchpriority="low"
				/>{/if}
			<button
				type="button"
				aria-label="Add or edit list"
				class="absolute right-2 top-2 z-30 grid h-8 w-8 place-items-center rounded-full bg-black/75 text-lg leading-none text-white transition hover:bg-black/95"
				onclick={(e) => {
					e.preventDefault();
					e.stopPropagation();
					window.location.assign(`/anime/${anime.anime_id}`);
				}}>+</button
			>
			<span
				class="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-amber-300"
				>★ {anime.average_score ? (anime.average_score / 10).toFixed(1) : '—'}</span
			>
			{#if anime.format}<span
					class="absolute left-2 top-9 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-200"
					>{anime.format}</span
				>{/if}
			{#if anime.status}<span
					class="absolute right-2 top-9 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-200"
					>{anime.status.replaceAll('_', ' ')}</span
				>{/if}
			{#if anime.subbed || anime.dubbed}<div class="absolute right-2 bottom-2 z-20 flex gap-1">
					{#if anime.subbed}<span
							class="flex h-7 items-center gap-1 rounded border border-white/20 bg-black/85 px-2 text-[12px] font-bold text-white"
							><svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								class="size-3.5"><use href="#pr-icon-subtitles"></use></svg
							>{anime.subbed}</span
						>{/if}
					{#if anime.dubbed}<span
							class="flex h-7 items-center gap-1 rounded border border-white/20 bg-black/85 px-2 text-[12px] font-bold text-white"
							><svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								class="size-3.5"><use href="#pr-icon-mic"></use></svg
							>{anime.dubbed}</span
						>{/if}
				</div>{/if}
			<div
				class="pointer-events-none absolute inset-0 grid place-items-center bg-black/20 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
			>
				<span class="grid h-12 w-12 place-items-center rounded-full bg-black/70 text-xl text-white"
					>▶</span
				>
			</div>
		</div>
		<div class="overflow-hidden px-1 pb-1 pt-2">
			<h3
				bind:this={titleEl}
				class:is-marquee={marquee}
				class="title-marquee truncate text-sm font-bold text-zinc-100 transition-colors duration-300 group-hover:text-primary"
				style={`--marquee-distance: -${overflowPx}px; --marquee-duration: ${Math.max(4, overflowPx / 35)}s;`}
			>
				{title}
			</h3>
			<p class="mt-1 text-[10px] text-zinc-500">
				{anime.season_year ?? ''} · {anime.duration ?? ''}
			</p>
		</div>
	</a>
{/if}
