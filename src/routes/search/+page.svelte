<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import FilterGroup from '$lib/components/FilterGroup.svelte';
	import FilterOption from '$lib/components/FilterOption.svelte';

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
	const PAGE_SIZE = 36;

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
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', '0');
		goto(`/search?${next.toString()}`, { keepFocus: true, noScroll: true });
	}

	const toggleListParam = (key: string, value: string) => {
		const current = params.getAll(key);
		const next = new URLSearchParams(params);
		next.delete(key);
		const values = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
		for (const v of values) next.append(key, v);
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', '0');
		goto(`/search?${next.toString()}`, { keepFocus: true, noScroll: true });
	};

	const isOn = (key: string, value: string) => params.getAll(key).includes(value);

	const goPage = (n: number) => {
		const next = new URLSearchParams(params);
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', String((n - 1) * PAGE_SIZE));
		goto(`/search?${next.toString()}`);
	};

	const setSingle = (key: string, value: string) => {
if (params.get(key) === value) setParam(key, null);
else setParam(key, value);
};

const selectClass =
		'w-full appearance-none rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2.5 text-sm text-white outline-none transition-colors hover:border-white/20 focus:border-primary/60';
</script>

<svelte:head>
	<title>Search{params.get('q') ? ` · ${params.get('q')}` : ''} — CloudHub</title>
</svelte:head>

<main class="c-1lw77zl min-h-screen bg-black text-white">
<h1 class="c-1lw77zl sr-only">Search anime on CloudHub</h1>
<div class="c-1lw77zl min-h-screen xl:ml-1.5">
<div class="c-1lw77zl mt-3 border-b border-gray-800/50 px-4 pt-1 pb-4 lg:hidden">
<div class="c-1lw77zl mb-4 flex flex-col gap-4">
<div class="c-1lw77zl grid grid-cols-2 gap-x-3 gap-y-4">
<div class="c-1lw77zl relative col-span-2 w-full">
<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">Search Anime</div>
<form class="c-1lw77zl relative w-full" onsubmit={(e) => { e.preventDefault(); setParam('q', q || null); }}>
<div class="c-1lw77zl pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
<svg class="c-1lw77zl h-[14px] w-[14px] text-gray-500" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 20 20"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="m19 19-4-4m0-7A7 7 0 1 1 1 8a7 7 0 0 1 14 0Z" class="c-1lw77zl"></path></svg>
</div>
<input
class="search-input c-1lw77zl block w-full rounded-lg border border-white/5 bg-[#141414] px-4 py-2.5 ps-9 text-sm font-medium text-gray-300 placeholder-gray-500 transition-colors focus:border-primary/50 focus:outline-none"
placeholder="Type to search..."
autocomplete="off"
type="search"
bind:value={q}
/>
</form>
</div>
{#each [{ key: 'genre', label: 'Genres', any: 'Select Genres' }, { key: 'year', label: 'Year', any: 'Any' }] as field}
<div class="c-1lw77zl relative w-full">
<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">{field.label}</div>
<select
class="dropdown-button c-1lw77zl flex w-full appearance-none rounded-lg border border-white/5 bg-[#141414] px-3 py-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-[#1a1a1a] focus:outline-none"
value={params.get(field.key) ?? ''}
onchange={(e) => setParam(field.key, e.currentTarget.value || null)}
>
<option value="">{field.any}</option>
{#if field.key === 'genre'}
{#each GENRES as genre}<option value={genre}>{genre}</option>{/each}
{:else}
{#each years as year}<option value={year}>{year}</option>{/each}
{/if}
</select>
</div>
{/each}
</div>
<div class="c-1lw77zl flex flex-col gap-4">
{#each [{ key: 'studio', label: 'Studio' }, { key: 'sort', label: 'Sort by' }] as field}
<div class="c-1lw77zl relative w-full">
<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">{field.label}</div>
<select
class="dropdown-button c-1lw77zl flex w-full appearance-none rounded-lg border border-white/5 bg-[#141414] px-3 py-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-[#1a1a1a] focus:outline-none"
value={params.get(field.key) ?? (field.key === 'sort' ? 'popularity' : '')}
onchange={(e) => setParam(field.key, e.currentTarget.value || null)}
>
{#if field.key === 'sort'}
{#each SORTS as sort}<option value={sort}>{sort[0].toUpperCase() + sort.slice(1)}</option>{/each}
{:else}
<option value="">Any</option>
{#each data.studios ?? [] as studio}<option value={studio}>{studio}</option>{/each}
{/if}
</select>
</div>
{/each}
</div>
</div>
</div>

<div class="c-1lw77zl flex h-full w-full flex-col">
<div class="c-1lw77zl hidden items-end gap-6 border-b border-gray-800/50 p-4 lg:flex">
<div class="c-1lw77zl grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-6 gap-y-4">
<div class="c-1lw77zl min-w-0">
<h2 class="c-1lw77zl mb-1 text-lg font-semibold">Search</h2>
<form class="c-1lw77zl relative rounded-xl" onsubmit={(e) => { e.preventDefault(); setParam('q', q || null); }}>
<div class="c-1lw77zl pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
<svg class="c-1lw77zl h-4 w-4 text-gray-400" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 20 20"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m19 19-4-4m0-7A7 7 0 1 1 1 8a7 7 0 0 1 14 0Z" class="c-1lw77zl"></path></svg>
</div>
<input
class="search-input c-1lw77zl block w-full rounded-xl bg-zinc-900 px-4 py-2.5 ps-10 text-sm font-medium text-white/90 placeholder-gray-400 transition-colors duration-200 outline-none"
placeholder="Search"
autocomplete="off"
type="search"
bind:value={q}
/>
</form>
</div>

<div class="c-1lw77zl relative min-w-0">
<div class="c-1lw77zl mb-1 text-lg font-semibold">Genres</div>
<select
class="dropdown-button c-1lw77zl flex w-full appearance-none items-center justify-between rounded-[10px] border border-transparent bg-zinc-900 py-2.5 pr-3 pl-3 text-sm font-medium text-gray-300 transition duration-200 hover:bg-zinc-800 focus:outline-none"
value={params.get('genre') ?? ''}
onchange={(e) => setParam('genre', e.currentTarget.value || null)}
>
<option value="">Any</option>
{#each GENRES as genre}<option value={genre}>{genre}</option>{/each}
</select>
</div>

<div class="c-1lw77zl relative min-w-0">
<div class="c-1lw77zl mb-1 text-lg font-semibold">Year</div>
<select
class="dropdown-button c-1lw77zl flex w-full appearance-none items-center justify-between rounded-[10px] border border-transparent bg-zinc-900 py-2.5 pr-3 pl-3 text-sm font-medium text-gray-300 transition duration-200 hover:bg-zinc-800 focus:outline-none"
value={params.get('year') ?? ''}
onchange={(e) => setParam('year', e.currentTarget.value || null)}
>
<option value="">Any</option>
{#each years as year}<option value={year}>{year}</option>{/each}
</select>
</div>

{#each [{ key: 'tag', label: 'Tags' }, { key: 'character', label: 'Character' }] as field}
<div class="c-1lw77zl relative min-w-0">
<div class="c-1lw77zl mb-1 text-lg font-semibold">{field.label}</div>
<select
class="dropdown-button c-1lw77zl flex w-full appearance-none items-center justify-between rounded-[10px] border border-transparent bg-zinc-900 py-2.5 pr-3 pl-3 text-sm font-medium text-gray-300 transition duration-200 hover:bg-zinc-800 focus:outline-none"
value={params.get(field.key) ?? ''}
onchange={(e) => setParam(field.key, e.currentTarget.value || null)}
>
<option value="">Any</option>
{#each (field.key === 'tag' ? (data.tags ?? []) : (data.characters ?? [])) as option}
<option value={option}>{option}</option>
{/each}
</select>
</div>
{/each}

{#each [{ key: 'staff', label: 'Staff' }, { key: 'studio', label: 'Studio' }] as field}
<div class="c-1lw77zl relative min-w-0">
<div class="c-1lw77zl mb-1 text-lg font-semibold">{field.label}</div>
<select
class="dropdown-button c-1lw77zl flex w-full appearance-none items-center justify-between rounded-[10px] border border-transparent bg-zinc-900 py-2.5 pr-3 pl-3 text-sm font-medium text-gray-300 transition duration-200 hover:bg-zinc-800 focus:outline-none"
value={params.get(field.key) ?? ''}
onchange={(e) => setParam(field.key, e.currentTarget.value || null)}
>
<option value="">Any</option>
{#each (field.key === 'studio' ? (data.studios ?? []) : (data.staff ?? [])) as option}
<option value={option}>{option}</option>
{/each}
</select>
</div>
{/each}
</div>
<div class="c-1lw77zl w-6 shrink-0"></div>
</div>

<div class="c-1lw77zl mt-6 flex h-full w-full flex-row gap-6 px-4">
<div class="c-1lw77zl hidden min-w-[220px] flex-col gap-4 lg:flex">
<FilterGroup title="Season">
{#each [{ value: 'WINTER', label: 'Winter' }, { value: 'SPRING', label: 'Spring' }, { value: 'SUMMER', label: 'Summer' }, { value: 'FALL', label: 'Fall' }] as option}
<FilterOption type="radio" name="radio-season" label={option.label} checked={params.get('season') === option.value} onchange={() => setSingle('season', option.value)} />
{/each}
</FilterGroup>

<FilterGroup title="Format">
{#each [{ value: 'TV', label: 'TV' }, { value: 'MOVIE', label: 'Movie' }, { value: 'SPECIAL', label: 'Special' }, { value: 'OVA', label: 'OVA' }, { value: 'ONA', label: 'ONA' }, { value: 'MUSIC', label: 'Music' }] as option}
<FilterOption type="radio" name="radio-format" label={option.label} checked={params.get('format') === option.value} onchange={() => setSingle('format', option.value)} />
{/each}
</FilterGroup>

<FilterGroup title="Status">
{#each [{ value: 'FINISHED', label: 'Finished' }, { value: 'RELEASING', label: 'Releasing' }, { value: 'NOT_YET_RELEASED', label: 'Not Yet Released' }, { value: 'CANCELLED', label: 'Cancelled' }] as option}
<FilterOption type="radio" name="radio-status" label={option.label} checked={params.get('status') === option.value} onchange={() => setSingle('status', option.value)} />
{/each}
</FilterGroup>

<FilterGroup title="Origin">
{#each [{ value: 'JP', label: 'Japan' }, { value: 'KR', label: 'South Korea' }, { value: 'CN', label: 'China' }, { value: 'TW', label: 'Taiwan' }] as option}
<FilterOption type="radio" name="radio-origin" label={option.label} checked={params.get('country') === option.value} onchange={() => setSingle('country', option.value)} />
{/each}
</FilterGroup>

<FilterGroup title="Audio">
{#each [{ value: 'SUB', label: 'Sub' }, { value: 'DUB', label: 'Dub' }, { value: 'SUB_DUB', label: 'Sub & Dub' }] as option}
<FilterOption type="radio" name="radio-audio" label={option.label} checked={params.get('audio') === option.value} onchange={() => setSingle('audio', option.value)} />
{/each}
</FilterGroup>

<FilterGroup title="Rating">
{#each RATINGS as rating}
<FilterOption type="radio" name="radio-rating" label={rating} checked={params.get('rating') === rating} onchange={() => setSingle('rating', rating)} />
{/each}
</FilterGroup>

<FilterGroup title="Sort by">
{#each [{ value: 'popularity', label: 'Popularity' }, { value: 'score', label: 'Score' }, { value: 'year', label: 'Year' }] as option}
<FilterOption type="radio" name="radio-sort" label={option.label} checked={(params.get('sort') ?? 'popularity') === option.value} onchange={() => setParam('sort', option.value)} />
{/each}
</FilterGroup>
</div>

<div class="c-1lw77zl mb-5 h-full w-full">
<div class="c-1lw77zl flex h-full w-full flex-col">
<h2 class="c-1lw77zl sr-only">Results</h2>
<div class="c-1lw77zl mb-4 text-sm text-gray-400">
<span class="c-1lw77zl tabular-nums">{(data.total ?? 0).toLocaleString("en-US")}</span> results found
</div>

{#if (data.data ?? []).length}
<div class="c-1lw77zl grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]">
{#each data.data as anime (anime.anime_id)}
<div class="c-1lw77zl mb-6">
<AnimeCard {anime} />
</div>
{/each}
</div>
{:else}
<p class="rounded-lg border border-dashed border-white/10 px-4 py-16 text-center text-sm text-zinc-500">
No anime matched those filters.
</p>
{/if}

{#if (data.totalPages ?? 1) > 1}
<nav class="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
<button
class="flex size-9 items-center justify-center rounded-full border border-white/10 text-white transition-colors hover:border-white/30 disabled:opacity-30"
disabled={data.page <= 1}
onclick={() => goPage(data.page - 1)}
aria-label="Previous page"
>
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4"><path d="m15 18-6-6 6-6"></path></svg>
</button>
{#each Array(Math.min(data.totalPages, 5)) as _, i}
{@const n = Math.max(1, Math.min(data.totalPages - 4, data.page - 2)) + i}
<button
class="flex size-9 items-center justify-center rounded-full text-sm font-bold transition-colors {n === data.page
? 'bg-primary text-white'
: 'border border-white/10 text-zinc-300 hover:border-white/30 hover:text-white'}"
onclick={() => goPage(n)}>{n}</button
>
{/each}
<button
class="flex size-9 items-center justify-center rounded-full border border-white/10 text-white transition-colors hover:border-white/30 disabled:opacity-30"
disabled={data.page >= data.totalPages}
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
</div>
</div>
</main>
