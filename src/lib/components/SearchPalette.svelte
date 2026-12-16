<script lang="ts">
	import { goto } from '$app/navigation';
	import { get, titleOf, type AnimeCardData } from '$lib/api';
	import { recentSearches } from '$lib/stores/app.svelte';

	let { open = $bindable(false) } = $props();

	let query = $state('');
	let results = $state<AnimeCardData[]>([]);
	let loading = $state(false);
	let active = $state(0);
	let input: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (open) {
			setTimeout(() => input?.focus(), 30);
			query = '';
			results = [];
		}
	});

	let timer: ReturnType<typeof setTimeout>;
	$effect(() => {
		const q = query;
		clearTimeout(timer);
		if (q.trim().length < 2) {
			results = [];
			return;
		}
		loading = true;
		timer = setTimeout(async () => {
			try {
				const res = await get<{ data: AnimeCardData[] }>(
					`/api/v1/search?q=${encodeURIComponent(q)}&per_page=8`
				);
				results = res.data;
				active = 0;
			} catch {
				results = [];
			} finally {
				loading = false;
			}
		}, 180);
	});

	function submit() {
		const q = query.trim();
		if (!q) return;
		recentSearches.add(q);
		open = false;
		goto(`/search?q=${encodeURIComponent(q)}`);
	}

	function onkey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			active = Math.min(results.length - 1, active + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			active = Math.max(0, active - 1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (results[active]) {
				open = false;
				goto(`/anime/${results[active].anime_id}`);
			} else submit();
		}
	}
</script>

{#if open}
	<div class="fixed inset-0 z-[10200] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm" onclick={() => (open = false)} role="presentation">
		<div
			class="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#0a0a0b] shadow-2xl shadow-black/80"
			role="dialog"
			aria-modal="true"
			aria-label="Search anime"
			onclick={(e) => e.stopPropagation()}
		>
			<div class="flex items-center gap-3 border-b border-white/10 px-4 py-3">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="size-5 text-zinc-500"><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg>
				<input
					bind:this={input}
					bind:value={query}
					onkeydown={onkey}
					type="text"
					class="w-full bg-transparent text-base text-white placeholder:text-zinc-600 focus:outline-none"
					placeholder="Search anime, studios, or genres"
					aria-label="Search"
					autocomplete="off"
				/>
				<kbd class="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-500">ESC</kbd>
			</div>

			<div class="max-h-[52vh] overflow-y-auto p-2">
				{#if loading}
					<p class="px-3 py-6 text-center text-sm text-zinc-500">Searching…</p>
				{:else if results.length}
					{#each results as anime, i}
						<a
							href="/anime/{anime.anime_id}"
							class="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors {i === active ? 'bg-white/5' : ''}"
							onclick={() => (open = false)}
						>
							<img src={anime.cover_image.medium} alt="" class="h-14 w-10 rounded object-cover" loading="lazy" />
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium text-white">{titleOf(anime)}</p>
								<p class="text-[11px] text-zinc-500">{anime.format} · {anime.season_year} · {anime.average_score}%</p>
							</div>
						</a>
					{/each}
					<button class="mt-1 w-full rounded-lg px-3 py-2 text-left text-xs text-primary hover:bg-white/5" onclick={submit}>
						See all results for “{query.trim()}”
					</button>
				{:else if query.trim().length >= 2}
					<p class="px-3 py-6 text-center text-sm text-zinc-500">No titles match “{query.trim()}”.</p>
				{:else}
					<div class="px-2 py-3">
						<p class="mb-2 px-1 text-[11px] font-semibold tracking-widest text-zinc-600 uppercase">Recent</p>
						{#if recentSearches.items.length}
							<div class="flex flex-wrap gap-1.5">
								{#each recentSearches.items as term}
									<button
										class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300 hover:border-white/20 hover:text-white"
										onclick={() => {
											recentSearches.add(term);
											open = false;
											goto(`/search?q=${encodeURIComponent(term)}`);
										}}>{term}</button>
									{/each}
							</div>
						{:else}
							<div class="flex flex-wrap gap-1.5">
								{#each ['One Piece', 'Solo Leveling', 'Jujutsu Kaisen', 'Oshi No Ko', 'Mashle'] as term}
									<button
										class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300 hover:border-white/20 hover:text-white"
										onclick={() => {
											recentSearches.add(term);
											open = false;
											goto(`/search?q=${encodeURIComponent(term)}`);
										}}>{term}</button>
									{/each}
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}
