<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import FilterGroup from '$lib/components/FilterGroup.svelte';

	const data = $derived(page.data as any);
	const params = $derived(page.url.searchParams);

	const GENRES = [
		'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo',
		'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life',
		'Sports', 'Supernatural', 'Thriller'
	];
	const FORMATS = ['TV', 'Movie', 'Special', 'OVA', 'ONA', 'Music'];
	const STATUSES = ['FINISHED', 'RELEASING', 'NOT_YET_RELEASED', 'CANCELLED'];
	const ORIGINS = ['Japan', 'South Korea', 'China', 'Taiwan'];
	const AUDIO = ['sub', 'dub', 'sub_dub'];
	const RATINGS = ['G', 'PG', 'PG-13', 'R', 'R+', 'Rx'];
	const SORTS = ['popularity', 'score', 'year'];

	let q = $state(params.get('q') ?? '');

	const years = $derived.by(() => {
		const out: string[] = [];
		for (let y = new Date().getFullYear() + 1; y >= 1970; y--) out.push(String(y));
		return out;
	});

	function setParam(key: string, value: string | null) {
		const next = new URLSearchParams(params);
		if (!value) next.delete(key);
		else next.set(key, value);
		next.delete('page');
		goto(`/search?${next.toString()}`, { keepFocus: true, noScroll: true });
	}

	const toggleListParam = (key: string, value: string) => {
		const current = params.getAll(key);
		const next = new URLSearchParams(params);
		next.delete(key);
		const values = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
		for (const v of values) next.append(key, v);
		next.delete('page');
		goto(`/search?${next.toString()}`, { keepFocus: true, noScroll: true });
	};

	const isOn = (key: string, value: string) => params.getAll(key).includes(value);

	const goPage = (n: number) => {
		const next = new URLSearchParams(params);
		next.set('page', String(n));
		goto(`/search?${next.toString()}`);
	};

	const selectClass =
		'w-full appearance-none rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2.5 text-sm text-white outline-none transition-colors hover:border-white/20 focus:border-primary/60';
</script>

<svelte:head>
	<title>Search{params.get('q') ? ` · ${params.get('q')}` : ''} — Re:ANIME</title>
</svelte:head>

<div class="px-4 pt-20 pb-8 text-white sm:px-6">
	<form
		class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-12"
		onsubmit={(e) => {
			e.preventDefault();
			setParam('q', q.trim() || null);
		}}
	>
		<label class="col-span-2 block md:col-span-3">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-300">Search</span>
			<div class="relative">
				<span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-500">
					<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.34-4.34"></path></svg>
				</span>
				<input
					bind:value={q}
					type="text"
					placeholder="Search anime"
					class="{selectClass} pl-9"
					autocomplete="off"
				/>
			</div>
		</label>

		<label class="block md:col-span-2">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-300">Genres</span>
			<select class={selectClass} value={params.get('genre') ?? ''} onchange={(e) => setParam('genre', e.currentTarget.value || null)}>
				<option value="">Any</option>
				{#each GENRES as g}<option value={g}>{g}</option>{/each}
			</select>
		</label>

		<label class="block md:col-span-2">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-300">Year</span>
			<select class={selectClass} value={params.get('year') ?? ''} onchange={(e) => setParam('year', e.currentTarget.value || null)}>
				<option value="">Any</option>
				{#each years as y}<option value={y}>{y}</option>{/each}
			</select>
		</label>

		<label class="block md:col-span-2">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-300">Studio</span>
			<select class={selectClass} value={params.get('studio') ?? ''} onchange={(e) => setParam('studio', e.currentTarget.value || null)}>
				<option value="">Any</option>
				{#each (data.config?.studios ?? []).slice(0, 60) as s}<option value={s}>{s}</option>{/each}
			</select>
		</label>

		<label class="col-span-2 block md:col-span-3">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-300">Sort</span>
			<select class={selectClass} value={params.get('sort') ?? 'popularity'} onchange={(e) => setParam('sort', e.currentTarget.value)}>
				{#each SORTS as s}<option value={s}>{s[0].toUpperCase() + s.slice(1)}</option>{/each}
			</select>
		</label>
	</form>

	<div class="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
		<aside class="space-y-3">
			<FilterGroup title="Season">
				{#each ['winter', 'spring', 'summer', 'fall'] as season}
					<label class="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-400 hover:text-white">
						<input type="checkbox" class="size-3.5 accent-primary" checked={isOn('season', season)} onchange={() => toggleListParam('season', season)} />
						<span class="capitalize">{season}</span>
					</label>
				{/each}
			</FilterGroup>

			<FilterGroup title="Format">
				{#each FORMATS as format}
					<label class="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-400 hover:text-white">
						<input type="checkbox" class="size-3.5 accent-primary" checked={isOn('format', format)} onchange={() => toggleListParam('format', format)} />
						<span>{format}</span>
					</label>
				{/each}
			</FilterGroup>

			<FilterGroup title="Status">
				{#each STATUSES as status}
					<label class="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-400 hover:text-white">
						<input type="checkbox" class="size-3.5 accent-primary" checked={isOn('status', status)} onchange={() => toggleListParam('status', status)} />
						<span>{status.replaceAll('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</span>
					</label>
				{/each}
			</FilterGroup>

			<FilterGroup title="Origin">
				{#each ORIGINS as origin}
					<label class="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-400 hover:text-white">
						<input type="checkbox" class="size-3.5 accent-primary" checked={isOn('country', origin)} onchange={() => toggleListParam('country', origin)} />
						<span>{origin}</span>
					</label>
				{/each}
			</FilterGroup>

			<FilterGroup title="Audio">
				{#each AUDIO as audio}
					<label class="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-400 hover:text-white">
						<input type="checkbox" class="size-3.5 accent-primary" checked={isOn('audio', audio)} onchange={() => toggleListParam('audio', audio)} />
						<span class="capitalize">{audio.replace('_', ' & ')}</span>
					</label>
				{/each}
			</FilterGroup>

			<FilterGroup title="Rating">
				{#each RATINGS as rating}
					<label class="flex cursor-pointer items-center gap-2 py-1 text-sm text-zinc-400 hover:text-white">
						<input type="checkbox" class="size-3.5 accent-primary" checked={isOn('rating', rating)} onchange={() => toggleListParam('rating', rating)} />
						<span>{rating}</span>
					</label>
				{/each}
			</FilterGroup>
		</aside>

		<div>
			<p class="mb-4 text-sm text-zinc-400">{data.total ?? 0} results found</p>

			{#if (data.results ?? []).length}
				<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
					{#each data.results as anime (anime.anime_id)}
						<AnimeCard {anime} />
					{/each}
				</div>
			{:else}
				<p class="rounded-lg border border-dashed border-white/10 px-4 py-16 text-center text-sm text-zinc-500">
					No anime matched those filters.
				</p>
			{/if}

			{#if (data.last_page ?? 1) > 1}
				<nav class="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
					<button
						class="flex size-9 items-center justify-center rounded-full border border-white/10 text-white transition-colors hover:border-white/30 disabled:opacity-30"
						disabled={data.page <= 1}
						onclick={() => goPage(data.page - 1)}
						aria-label="Previous page"
					>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4"><path d="m15 18-6-6 6-6"></path></svg>
					</button>
					{#each Array(Math.min(data.last_page, 5)) as _, i}
						{@const n = Math.max(1, Math.min(data.last_page - 4, data.page - 2)) + i}
						<button
							class="flex size-9 items-center justify-center rounded-full text-sm font-bold transition-colors {n === data.page
								? 'bg-primary text-black'
								: 'border border-white/10 text-zinc-300 hover:border-white/30 hover:text-white'}"
							onclick={() => goPage(n)}>{n}</button
						>
					{/each}
					<button
						class="flex size-9 items-center justify-center rounded-full border border-white/10 text-white transition-colors hover:border-white/30 disabled:opacity-30"
						disabled={data.page >= data.last_page}
						onclick={() => goPage(data.page + 1)}
						aria-label="Next page"
					>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4"><path d="m9 18 6-6-6-6"></path></svg>
					</button>
				</nav>
			{/if}
		</div>
	</div>
</div>
