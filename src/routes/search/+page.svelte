<script lang="ts">
	import { untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { navigating, page } from '$app/state';
	import { goto } from '$app/navigation';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import FilterGroup from '$lib/components/FilterGroup.svelte';
	import FilterOption from '$lib/components/FilterOption.svelte';
	import FilterDropdown from '$lib/components/FilterDropdown.svelte';
	import { icons } from '$lib/icons';

	const data = $derived(page.data as any);
	const params = $derived(page.url.searchParams);
	const vocabulary = $derived(data.filters ?? {});

	const PAGE_SIZE = 36;

	const SEASONS = ['Any Season', 'Winter', 'Spring', 'Summer', 'Fall'];
	const FORMATS = ['Any Format', 'TV', 'Movie', 'Special', 'OVA', 'ONA', 'Music'];
	const STATUSES = ['Any Status', 'Finished', 'Releasing', 'Not Yet Released', 'Cancelled'];
	const ORIGINS = ['Any Origin', 'Japan', 'South Korea', 'China', 'Taiwan'];
	const AUDIO = ['Any Audio', 'Subbed', 'Dubbed', 'Both'];
	const RATINGS = ['Any Rating', 'G', 'PG', 'PG-13', 'R-17+', 'R+', 'RX'];
	const SORTS = ['Popularity', 'Trending', 'Average Score', 'Newest', 'Title'];
	const ANY_LABELS: Record<string, string> = {
		status: 'Any Status',
		format: 'Any Format',
		season: 'Any Season',
		country: 'Any Origin',
		audio: 'Any Audio',
		rating: 'Any Rating'
	};

	const years = $derived.by(() => {
		const out: string[] = [];
		for (let y = new Date().getFullYear(); y >= 1977; y--) out.push(String(y));
		return out;
	});

	const values = (key: string) =>
		(params.get(key) ?? '')
			.split(',')
			.map((v) => v.trim())
			.filter((v) => v && !v.startsWith('!'));

	const excludedValues = (key: string) =>
		(params.get(key) ?? '')
			.split(',')
			.map((v) => v.trim())
			.filter((v) => v.startsWith('!'))
			.map((v) => v.slice(1));

	let q = $state(params.get('q') ?? '');

	// Chips pop in and out as filters come and go; readers who asked for less motion
	// get the layout change without the movement.
	const motion =
		typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const chipMotion = motion ? { duration: 170, y: -6 } : { duration: 0, y: 0 };
	let expanded = $state(false);
	// Snapshot of filters removed by Clear all, restorable via Undo.
	let clearedSnap = $state<string | null>(null);
	let clearTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		q = params.get('q') ?? '';
	});

	function navigate(next: URLSearchParams) {
		clearedSnap = null;
		// Paging lives at the end of the query, the way the reference writes it.
		next.delete('limit');
		next.delete('offset');
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', '0');
		goto(`/search?${next.toString()}`, { keepFocus: true, noScroll: true });
	}

	function setValues(key: string, list: string[], excluded: string[] = []) {
		const next = new URLSearchParams(params);
		const entries = [...list, ...excluded.map((value) => `!${value}`)];
		if (entries.length) next.set(key, entries.join(','));
		else next.delete(key);
		navigate(next);
	}

	function setSingle(key: string, value: string | null) {
		const next = new URLSearchParams(params);
		if (value) next.set(key, value);
		else next.delete(key);
		navigate(next);
	}

	const toggleSidebar = (key: string, value: string) => {
		if ((params.get(key) ?? '') === value) setSingle(key, null);
		else setSingle(key, value);
	};

	const goPage = (n: number) => {
		const next = new URLSearchParams(params);
		next.delete('limit');
		next.delete('offset');
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', String((n - 1) * PAGE_SIZE));
		goto(`/search?${next.toString()}`);
	};

	const resetAll = () => goto('/search?limit=' + PAGE_SIZE + '&offset=0', { keepFocus: true });
	function clearAllFilters() {
		clearedSnap = params.toString();
		clearTimeout(clearTimer);
		clearTimer = setTimeout(() => (clearedSnap = null), 6000);
		goto('/search?limit=' + PAGE_SIZE + '&offset=0', { keepFocus: true, noScroll: true });
	}
	function undoClear() {
		const snap = clearedSnap;
		clearedSnap = null;
		clearTimeout(clearTimer);
		if (snap) goto(`/search?${snap}`, { keepFocus: true, noScroll: true });
	}

	const submitQuery = (event: Event) => {
		event.preventDefault();
		const next = new URLSearchParams(params);
		if (q) next.set('q', q);
		else next.delete('q');
		navigate(next);
	};

	/* ------------------------------------------------------------- mobile -- */

	const SORT_VALUES: Record<string, string> = {
		Popularity: 'popularity_desc',
		Trending: 'trending_desc',
		'Average Score': 'score_desc',
		Newest: 'year_desc',
		Title: 'title'
	};
	const SORT_LABELS: Record<string, string> = {
		popularity_desc: 'Popularity',
		trending_desc: 'Trending',
		score_desc: 'Average Score',
		year_desc: 'Newest',
		title: 'Title'
	};
	// The menu speaks the reference's short ratings; the catalogue stores AniList's
	// long-form name, so the URL carries the label that actually matches rows.
	const RATING_VALUES: Record<string, string> = {
		G: 'G - All Ages',
		PG: 'PG - Children',
		'PG-13': 'PG-13 - Teens 13 or older',
		'R-17+': 'R - 17+ (violence & profanity)',
		'R+': 'R+ - Mild Nudity',
		RX: 'Rx - Hentai'
	};
	const RATING_LABELS: Record<string, string> = Object.fromEntries(
		Object.entries(RATING_VALUES).map(([short, long]) => [long, short])
	);
	const AUDIO_VALUES: Record<string, string> = { Subbed: 'sub', Dubbed: 'dub', Both: 'both' };
	const AUDIO_LABELS: Record<string, string> = { sub: 'Subbed', dub: 'Dubbed', both: 'Both' };
	const ORIGIN_VALUES: Record<string, string> = {
		Japan: 'JP',
		'South Korea': 'KR',
		China: 'CN',
		Taiwan: 'TW'
	};
	const ORIGIN_LABELS: Record<string, string> = {
		JP: 'Japan',
		KR: 'South Korea',
		CN: 'China',
		TW: 'Taiwan'
	};

	const originValue = (label: string) => ORIGIN_VALUES[label] ?? label;
	const originLabel = (value: string) => ORIGIN_LABELS[value] ?? value;
	const seasonLabel = (value: string) =>
		value ? value.charAt(0) + value.slice(1).toLowerCase() : '';

	const FORMAT_LABELS: Record<string, string> = {
		TV: 'TV',
		MOVIE: 'Movie',
		SPECIAL: 'Special',
		OVA: 'OVA',
		ONA: 'ONA',
		MUSIC: 'Music'
	};
	const formatLabel = (value: string) => FORMAT_LABELS[value] ?? seasonLabel(value);

	// Menus on the narrow layout write the URL straight away, like the original.
	const pick = (key: string, list: string[], map: (value: string) => string = (v) => v) => {
		const picked = list[0] ?? '';
		setSingle(key, !picked || picked === ANY_LABELS[key] ? null : map(picked));
	};

	// Entity pickers ask the API for one page at a time, as the original does.
	const facetCache = new Map<string, string[]>();
	const facetFetch =
		(kind: 'characters' | 'staff' | 'studios') =>
		async (query: string): Promise<string[]> => {
			const cacheKey = kind + ':' + query;
			const cached = facetCache.get(cacheKey);
			if (cached) return cached;
			const res = await fetch(`/api/v1/search/facets/${kind}?q=${encodeURIComponent(query)}`);
			if (!res.ok) return [];
			const body = (await res.json()) as { values?: string[] };
			const values = body.values ?? [];
			if (facetCache.size >= 200) facetCache.clear();
			facetCache.set(cacheKey, values);
			return values;
		};

	const applyQuery = () => {
		const next = new URLSearchParams(params);
		if (q) next.set('q', q);
		else next.delete('q');
		navigate(next);
	};

	const FILTER_LABELS: Record<string, string> = {
		q: 'Search',
		genre: 'Genre',
		tag: 'Tag',
		character: 'Character',
		staff: 'Staff',
		studio: 'Studio',
		year: 'Year',
		season: 'Season',
		format: 'Format',
		status: 'Status',
		country: 'Origin',
		audio: 'Audio',
		rating: 'Rating',
		sort: 'Sort'
	};

	const filterValueLabel = (key: string, value: string) => {
		if (key === 'season') return seasonLabel(value);
		if (key === 'format') return formatLabel(value);
		if (key === 'audio') return AUDIO_LABELS[value] ?? value;
		if (key === 'rating') return RATING_LABELS[value] ?? value;
		if (key === 'country') return originLabel(value);
		if (key === 'sort') return SORT_LABELS[value] ?? value;
		if (key === 'status')
			return value
				.replace(/_/g, ' ')
				.toLowerCase()
				.replace(/^./, (c) => c.toUpperCase());
		return value;
	};

	const chips = $derived.by(() => {
		const out: { key: string; value: string; text: string; excluded: boolean }[] = [];
		for (const [key, raw] of params) {
			const label = FILTER_LABELS[key];
			if (!label || !raw) continue;
			for (const entry of raw
				.split(',')
				.map((v) => v.trim())
				.filter(Boolean)) {
				const excluded = entry.startsWith('!');
				const value = excluded ? entry.slice(1) : entry;
				out.push({
					key,
					value,
					excluded,
					text: key === 'q' ? `“${value}”` : `${filterValueLabel(key, value)}`
				});
			}
		}
		return out;
	});

	function removeChip(key: string, value: string) {
		const next = new URLSearchParams(params);
		if (key === 'q') {
			next.delete('q');
			q = '';
			return navigate(next);
		}
		const kept = (next.get(key) ?? '')
			.split(',')
			.map((v) => v.trim())
			.filter((v) => v && v.replace(/^!/, '') !== value);
		if (kept.length) next.set(key, kept.join(','));
		else next.delete(key);
		navigate(next);
	}

	const total = $derived(data.total ?? 0);

	// The count rushes from the previous number to the new one on every filter and
	// query change, the way the original's result counter does.
	let shownTotal = $state(0);

	$effect(() => {
		const target = total;
		const from = untrack(() => shownTotal);
		if (from === target) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			shownTotal = target;
			return;
		}
		const started = performance.now();
		// Measured on the reference: 21,969 -> 5,773 took ~604 ms, stepping
		// almost exactly in step with elapsed time.
		const duration = 600;
		let frame = 0;
		const step = (now: number) => {
			const progress = Math.min(1, (now - started) / duration);
			shownTotal = Math.round(from + (target - from) * progress);
			if (progress < 1) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});
	const results = $derived(data.data ?? []);
	const currentPage = $derived(data.page ?? 1);
	const totalPages = $derived(data.totalPages ?? 1);
	const pages = $derived.by(() => {
		if (totalPages <= 3) return Array.from({ length: totalPages }, (_, i) => i + 1);
		// The window follows the reader: on page 3 it reads 3 4 5, and never runs
		// past the last page.
		const start = Math.min(currentPage, totalPages - 2);
		return [start, start + 1, start + 2];
	});

	const paginationBtn =
		'flex h-10 w-10 items-center justify-center rounded-full text-sm font-medium transition duration-200';
</script>

<svelte:head>
	<title>Search Anime | CloudHub</title>
	<meta
		name="description"
		content="Search thousands of anime by title, genre, season and year on CloudHub, then filter by format, status and episode count."
	/>
</svelte:head>

<div class="c-1lw77zl min-h-screen bg-black text-white">
	<h1 class="c-1lw77zl sr-only">Search anime on CloudHub</h1>
	<div class="c-1lw77zl min-h-screen xl:ml-1.5">
		<div class="c-1lw77zl flex h-full w-full flex-col">
			<div class="c-1lw77zl mt-3 border-b border-gray-800/50 px-4 pt-1 pb-4 lg:hidden">
				{#snippet controls()}
					<div class="c-1lw77zl flex h-full w-full flex-col justify-end">
						<div class="c-1lw77zl flex h-full w-full flex-col justify-end">
							<div
								class="c-1lw77zl grid grid-cols-3 px-1 pb-1.5 text-center text-[11px] font-medium tracking-wide text-gray-400"
							>
								<span class="c-1lw77zl">Apply</span>
								<span class="c-1lw77zl">Reset</span>
								<span class="c-1lw77zl">Expand</span>
							</div>
							<div
								class="c-1lw77zl flex h-[42px] w-full items-center divide-x divide-white/5 overflow-hidden rounded-lg border border-white/5 bg-[#111]"
							>
								<button
									class="c-1lw77zl flex h-full flex-1 items-center justify-center text-white/70 transition-colors hover:bg-white/5 hover:text-white active:scale-95"
									aria-label="Apply"
									onclick={applyQuery}
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.5"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="size-4"
										><path
											d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"
										></path></svg
									>
								</button>
								<button
									class="c-1lw77zl flex h-full flex-1 items-center justify-center text-white/70 transition-colors hover:bg-white/5 hover:text-white active:scale-95"
									aria-label="Reset"
									onclick={resetAll}
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.5"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="size-4"
										><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path
											d="M3 3v5h5"
										></path></svg
									>
								</button>
								<button
									class="c-1lw77zl flex h-full flex-1 items-center justify-center text-white/70 transition-colors hover:bg-white/5 hover:text-white active:scale-95"
									aria-label="Expand"
									aria-expanded={expanded}
									onclick={() => (expanded = !expanded)}
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.5"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="size-4 transition-transform duration-300 {expanded ? 'rotate-180' : ''}"
										><path d="m6 9 6 6 6-6"></path></svg
									>
								</button>
							</div>
						</div>
					</div>
				{/snippet}
				<div class="c-1lw77zl filter-grid mb-4 flex flex-col gap-4">
					<div class="c-1lw77zl filter-grid grid grid-cols-2 gap-x-3 gap-y-4">
						<div class="c-1lw77zl relative col-span-2 w-full">
							<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
								Search Anime
							</div>
							<form class="c-1lw77zl relative w-full" onsubmit={submitQuery}>
								<div
									class="c-1lw77zl pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3"
								>
									<svg
										class="c-1lw77zl h-[14px] w-[14px] text-gray-500"
										aria-hidden="true"
										xmlns="http://www.w3.org/2000/svg"
										fill="none"
										viewBox="0 0 20 20"
										><path
											stroke="currentColor"
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2.5"
											d="m19 19-4-4m0-7A7 7 0 1 1 1 8a7 7 0 0 1 14 0Z"
											class="c-1lw77zl"
										></path></svg
									>
								</div>
								<input
									class="search-input c-1lw77zl block w-full rounded-lg border border-white/5 bg-[#141414] px-4 py-2.5 ps-9 text-sm font-medium text-gray-300 placeholder-gray-500 transition-colors focus:outline-none"
									placeholder="Type to search..."
									autocomplete="off"
									type="search"
									bind:value={q}
								/>
							</form>
						</div>
						<div class="c-1lw77zl relative w-full">
							<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
								Genres
							</div>
							<FilterDropdown
								variant="mobile"
								kind="grid"
								placeholder="Select Genres"
								searchPlaceholder=""
								options={vocabulary.genres ?? []}
								selected={values('genre')}
								excluded={excludedValues('genre')}
								onchange={(list, excluded) => setValues('genre', list, excluded)}
							/>
						</div>
						<div class="c-1lw77zl relative w-full">
							<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
								Tags
							</div>
							<FilterDropdown
								variant="mobile"
								kind="search-xl"
								placeholder="Select Tags"
								searchPlaceholder="Search tags..."
								options={vocabulary.tags ?? []}
								selected={values('tag')}
								excluded={excludedValues('tag')}
								onchange={(list, excluded) => setValues('tag', list, excluded)}
							/>
						</div>
						<div class="c-1lw77zl relative w-full">
							<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
								Year
							</div>
							<FilterDropdown
								variant="mobile"
								kind="year"
								placeholder="Any year"
								searchPlaceholder="Search year..."
								options={years}
								selected={values('year')}
								onchange={(list) => pick('year', list)}
							/>
						</div>
						<div class="c-1lw77zl relative w-full">
							<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
								Status
							</div>
							<FilterDropdown
								variant="mobile"
								kind="list"
								placeholder="Any Status"
								options={STATUSES}
								selected={values('status')}
								onchange={(list) => pick('status', list)}
							/>
						</div>
						<div class="c-1lw77zl relative w-full">
							<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
								Format
							</div>
							<FilterDropdown
								variant="mobile"
								kind="list"
								placeholder="Any Format"
								options={FORMATS}
								selected={values('format').map(formatLabel)}
								onchange={(list) => pick('format', list, (v) => v.toUpperCase())}
							/>
						</div>
						{#if expanded}
							<div class="c-1lw77zl relative w-full">
								<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
									Sort by
								</div>
								<FilterDropdown
									variant="mobile"
									kind="list"
									placeholder="Popularity"
									options={SORTS}
									selected={params.get('sort')
										? values('sort').map((v) => SORT_LABELS[v] ?? v)
										: ['Popularity']}
									onchange={(list) => pick('sort', list, (v) => SORT_VALUES[v] ?? v)}
								/>
							</div>
						{:else}
							{@render controls()}
						{/if}
					</div>
					{#if expanded}
						<div class="c-1lw77zl">
							<div class="c-1lw77zl grid grid-cols-2 gap-x-3 gap-y-4 border-t border-white/5 pt-4">
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Season
									</div>
									<FilterDropdown
										variant="mobile"
										kind="list"
										placeholder="Any"
										options={SEASONS}
										selected={values('season').map(seasonLabel)}
										onchange={(list) => pick('season', list, (v) => v.toUpperCase())}
									/>
								</div>
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Origin
									</div>
									<FilterDropdown
										variant="mobile"
										kind="list"
										placeholder="Any"
										options={ORIGINS}
										selected={values('country').map(originLabel)}
										onchange={(list) => pick('country', list, originValue)}
									/>
								</div>
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Audio
									</div>
									<FilterDropdown
										variant="mobile"
										kind="list"
										placeholder="Any"
										options={AUDIO}
										selected={values('audio').map((v) => AUDIO_LABELS[v] ?? v)}
										onchange={(list) => pick('audio', list, (v) => AUDIO_VALUES[v] ?? v)}
									/>
								</div>
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Rating
									</div>
									<FilterDropdown
										variant="mobile"
										kind="list"
										placeholder="Any"
										options={RATINGS}
										selected={values('rating').map((v) => RATING_LABELS[v] ?? v)}
										onchange={(list) => pick('rating', list, (v) => RATING_VALUES[v] ?? v)}
									/>
								</div>
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Character
									</div>
									<FilterDropdown
										variant="mobile"
										kind="search"
										placeholder="Any"
										searchPlaceholder="Search characters..."
										options={vocabulary.characters ?? []}
										fetcher={facetFetch('characters')}
										selected={values('character')}
										excluded={excludedValues('character')}
										onchange={(list, excluded) => setValues('character', list, excluded)}
									/>
								</div>
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Staff
									</div>
									<FilterDropdown
										variant="mobile"
										kind="search"
										placeholder="Any"
										searchPlaceholder="Search staff..."
										options={vocabulary.staff ?? []}
										fetcher={facetFetch('staff')}
										selected={values('staff')}
										excluded={excludedValues('staff')}
										onchange={(list, excluded) => setValues('staff', list, excluded)}
									/>
								</div>
								<div class="c-1lw77zl relative w-full">
									<div class="c-1lw77zl mb-1.5 pl-1 text-[13px] font-bold tracking-wide text-white">
										Studio
									</div>
									<FilterDropdown
										variant="mobile"
										kind="search"
										placeholder="Any"
										searchPlaceholder="Search studios..."
										options={vocabulary.studios ?? []}
										fetcher={facetFetch('studios')}
										selected={values('studio')}
										excluded={excludedValues('studio')}
										onchange={(list, excluded) => setValues('studio', list, excluded)}
									/>
								</div>
								{@render controls()}
							</div>
						</div>
					{/if}
				</div>
			</div>
			<div class="c-1lw77zl hidden items-end gap-6 border-b border-gray-800/50 p-4 lg:flex">
				<div
					class="c-1lw77zl grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-6 gap-y-4"
				>
					<div class="c-1lw77zl min-w-0">
						<h2 class="c-1lw77zl mb-1 text-lg font-semibold">Search</h2>
						<form class="c-1lw77zl relative rounded-xl" onsubmit={submitQuery}>
							<div
								class="c-1lw77zl pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3"
							>
								<svg
									class="c-1lw77zl h-4 w-4 text-gray-400"
									aria-hidden="true"
									xmlns="http://www.w3.org/2000/svg"
									fill="none"
									viewBox="0 0 20 20"
									><path
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="m19 19-4-4m0-7A7 7 0 1 1 1 8a7 7 0 0 1 14 0Z"
										class="c-1lw77zl"
									></path></svg
								>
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
						<FilterDropdown
							label="Genres"
							kind="grid"
							placeholder="Any"
							options={vocabulary.genres ?? []}
							selected={values('genre')}
							excluded={excludedValues('genre')}
							onchange={(list, excluded) => setValues('genre', list, excluded)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Year"
							kind="year"
							placeholder="Any"
							searchPlaceholder="Search year..."
							options={years}
							selected={values('year')}
							excluded={excludedValues('year')}
							onchange={(list, excluded) => setValues('year', list, excluded)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Tags"
							kind="search-xl"
							placeholder="Any"
							searchPlaceholder="Search tags..."
							options={vocabulary.tags ?? []}
							selected={values('tag')}
							excluded={excludedValues('tag')}
							onchange={(list, excluded) => setValues('tag', list, excluded)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Character"
							kind="search"
							placeholder="Any"
							searchPlaceholder="Search characters..."
							options={vocabulary.characters ?? []}
							fetcher={facetFetch('characters')}
							selected={values('character')}
							excluded={excludedValues('character')}
							onchange={(list, excluded) => setValues('character', list, excluded)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Staff"
							kind="search"
							placeholder="Any"
							searchPlaceholder="Search staff..."
							options={vocabulary.staff ?? []}
							fetcher={facetFetch('staff')}
							selected={values('staff')}
							excluded={excludedValues('staff')}
							onchange={(list, excluded) => setValues('staff', list, excluded)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Studio"
							kind="search"
							placeholder="Any"
							searchPlaceholder="Search studios..."
							options={vocabulary.studios ?? []}
							fetcher={facetFetch('studios')}
							selected={values('studio')}
							excluded={excludedValues('studio')}
							onchange={(list, excluded) => setValues('studio', list, excluded)}
						/>
					</div>
				</div>
				<div class="c-1lw77zl w-6 shrink-0"></div>
			</div>

			<div class="c-1lw77zl mt-6 flex h-full w-full flex-row gap-6 px-4">
				<div class="c-1lw77zl hidden min-w-[220px] flex-col gap-4 lg:flex">
					<FilterGroup title="Season">
						{#each [{ value: 'WINTER', label: 'Winter' }, { value: 'SPRING', label: 'Spring' }, { value: 'SUMMER', label: 'Summer' }, { value: 'FALL', label: 'Fall' }] as option, __key (option.value + ':' + __key)}
							<FilterOption
								type="radio"
								name="radio-season"
								label={option.label}
								checked={(params.get('season') ?? '') === option.value}
								onchange={() => toggleSidebar('season', option.value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Format">
						{#each [['TV', 'TV'], ['MOVIE', 'Movie'], ['SPECIAL', 'Special'], ['OVA', 'OVA'], ['ONA', 'ONA'], ['MUSIC', 'Music']] as [value, label], __row (value + ':' + __row)}
							<FilterOption
								type="radio"
								name="radio-format"
								{label}
								checked={params.get('format') === value}
								onchange={() => toggleSidebar('format', value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Status">
						{#each ['Finished', 'Releasing', 'Not Yet Released', 'Cancelled'] as value, __key (value + ':' + __key)}
							<FilterOption
								type="radio"
								name="radio-status"
								label={value}
								checked={params.get('status') === value}
								onchange={() => toggleSidebar('status', value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Origin">
						{#each [{ value: 'JP', label: 'Japan' }, { value: 'KR', label: 'South Korea' }, { value: 'CN', label: 'China' }, { value: 'TW', label: 'Taiwan' }] as option, __key (option.value + ':' + __key)}
							<FilterOption
								type="radio"
								name="radio-origin"
								label={option.label}
								checked={(params.get('country') ?? '') === option.value}
								onchange={() => toggleSidebar('country', option.value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Audio">
						{#each [{ value: 'sub', label: 'Subbed' }, { value: 'dub', label: 'Dubbed' }, { value: 'both', label: 'Both' }] as option, __key (option.value + ':' + __key)}
							<FilterOption
								type="radio"
								name="radio-audio"
								label={option.label}
								checked={(params.get('audio') ?? '') === option.value}
								onchange={() => toggleSidebar('audio', option.value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Rating">
						{#each Object.entries(RATING_VALUES) as [short, value], __key (value + ':' + __key)}
							<FilterOption
								type="radio"
								name="radio-rating"
								label={short}
								checked={params.get('rating') === value}
								onchange={() => toggleSidebar('rating', value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Sort by">
						{#each Object.entries(SORT_VALUES) as [label, value], __row (value + ':' + __row)}
							<FilterOption
								type="radio"
								name="radio-sort"
								{label}
								checked={params.get('sort') === value}
								onchange={() => setSingle('sort', value)}
							/>
						{/each}
					</FilterGroup>
				</div>

				<div class="c-1lw77zl mb-5 h-full w-full">
					<div class="c-1lw77zl flex h-full w-full flex-col">
						<h2 class="c-1lw77zl sr-only">Results</h2>
						{#if chips.length}
							<div class="c-1lw77zl mb-3 flex flex-wrap gap-2" aria-label="Active filters">
								{#each chips as chip (chip.key + ':' + (chip.excluded ? '!' : '') + chip.value)}
									<button
										type="button"
										class="chip c-1lw77zl {chip.excluded ? 'chip-exclude' : ''}"
										onclick={() => removeChip(chip.key, chip.value)}
										in:fly={chipMotion}
										out:fly={{ duration: chipMotion.duration, y: -6 }}
										>{chip.excluded ? '− ' : ''}{chip.text} ×</button
									>
								{/each}
								<button
									type="button"
									in:fly={chipMotion}
									class="chip c-1lw77zl hover:border-red-500/60 hover:text-red-400"
									style="min-width:42px;height:36px;justify-content:center"
									onclick={clearAllFilters}
									aria-label="Clear all filters"
									title="Clear all filters"
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="c-1lw77zl size-3.5"
									>
										{@html icons.trash}
									</svg><span>Clear all</span>
								</button>
							</div>
						{/if}
						{#if clearedSnap && !chips.length}
							<div class="c-1lw77zl mb-3 flex items-center gap-3 text-sm text-gray-400">
								<span class="c-1lw77zl">Filters cleared.</span>
								<button
									type="button"
									class="c-1lw77zl font-medium text-primary transition-opacity hover:opacity-80"
									onclick={undoClear}>Undo</button
								>
							</div>
						{/if}
						<div class="c-1lw77zl mb-4 text-sm text-gray-400">
							<span class="c-1lw77zl tabular-nums">{shownTotal.toLocaleString('en-US')}</span>
							results found
						</div>

						{#if results.length}
							<div
								class="c-1lw77zl grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(165px,1fr))] transition-opacity duration-200" class:opacity-40={Boolean(navigating.to)}
							>
								{#each results as anime, __key (anime.anime_id + ':' + __key)}
									<div class="c-1lw77zl mb-6">
										<AnimeCard {anime} />
									</div>
								{/each}
							</div>
						{:else}
							<div class="c-1lw77zl flex flex-col items-center justify-center py-20">
								<div class="c-1lw77zl flex flex-col items-center text-center">
									<div class="c-1lw77zl relative mb-8 h-20 w-20">
										<div class="c-1lw77zl absolute inset-0 rounded-xl bg-zinc-900"></div>
										<div class="c-1lw77zl absolute inset-0 flex items-center justify-center">
											<svg
												class="c-1lw77zl h-8 w-8 text-primary"
												xmlns="http://www.w3.org/2000/svg"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="1.5"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
											>
												<circle cx="11" cy="11" r="8" class="c-1lw77zl"></circle>
												<line x1="21" y1="21" x2="16.65" y2="16.65" class="c-1lw77zl"></line>
											</svg>
										</div>
									</div>
									<h3 class="c-1lw77zl mb-2 text-xl font-semibold text-white/90">No matches</h3>
									<p class="c-1lw77zl mb-6 max-w-[280px] text-sm text-gray-400">
										We couldn't find any anime that matches your current filters.
									</p>
									<button
										class="c-1lw77zl flex items-center rounded-xl bg-zinc-900 px-4 py-2 text-sm text-gray-300 transition duration-200 hover:bg-zinc-800 hover:text-white"
										onclick={resetAll}
									>
										<svg
											class="c-1lw77zl mr-2 h-4 w-4"
											xmlns="http://www.w3.org/2000/svg"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
										>
											<path d="M19 12H5" class="c-1lw77zl"></path>
											<path d="M12 19l-7-7 7-7" class="c-1lw77zl"></path>
										</svg> Reset Filters
									</button>
								</div>
							</div>
						{/if}

						{#if totalPages > 1}
							<div class="c-1lw77zl my-5 flex justify-center">
								<div class="c-1lw77zl flex items-center gap-2">
									<button
										disabled={currentPage <= 1}
										class="{paginationBtn} {currentPage <= 1
											? 'cursor-not-allowed bg-zinc-800/50 text-white/40'
											: 'bg-zinc-800 text-white/80 hover:bg-zinc-700'}"
										aria-label="Previous page"
										onclick={() => goPage(currentPage - 1)}
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											fill="none"
											viewBox="0 0 24 24"
											stroke-width="2"
											stroke="currentColor"
											class="c-1lw77zl h-4 w-4"
											aria-hidden="true"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												d="M15.75 19.5L8.25 12l7.5-7.5"
												class="c-1lw77zl"
											></path>
										</svg>
									</button>
									{#each pages as n, __key (n + ':' + __key)}
										<button
											class="{paginationBtn} {n === currentPage
												? 'bg-primary text-black'
												: 'bg-zinc-800 text-white/80 hover:bg-zinc-700'}"
											onclick={() => goPage(n)}>{n}</button
										>
									{/each}
									{#if totalPages > 3}
										<button
											disabled
											class="c-1lw77zl flex h-10 w-10 cursor-default items-center justify-center rounded-full bg-zinc-800 text-sm font-medium text-white/80"
											>...</button
										>
										<button
											class="{paginationBtn} bg-zinc-800 text-white/80 hover:bg-zinc-700"
											onclick={() => goPage(totalPages)}>{totalPages}</button
										>
									{/if}
									<button
										disabled={currentPage >= totalPages}
										class="{paginationBtn} {currentPage >= totalPages
											? 'cursor-not-allowed bg-zinc-800/50 text-white/40'
											: 'bg-zinc-800 text-white/80 hover:bg-zinc-700'}"
										aria-label="Next page"
										onclick={() => goPage(currentPage + 1)}
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											fill="none"
											viewBox="0 0 24 24"
											stroke-width="2"
											stroke="currentColor"
											class="c-1lw77zl h-4 w-4"
											aria-hidden="true"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												d="M8.25 4.5l7.5 7.5-7.5 7.5"
												class="c-1lw77zl"
											></path>
										</svg>
									</button>
								</div>
							</div>
						{/if}
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
