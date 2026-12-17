<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import FilterGroup from '$lib/components/FilterGroup.svelte';
	import FilterOption from '$lib/components/FilterOption.svelte';
	import FilterDropdown from '$lib/components/FilterDropdown.svelte';

	const data = $derived(page.data as any);
	const params = $derived(page.url.searchParams);
	const vocabulary = $derived(data.filters ?? {});

	const PAGE_SIZE = 36;

	const SEASONS = ['Any Season', 'Winter', 'Spring', 'Summer', 'Fall'];
	const FORMATS = ['Any Format', 'TV', 'Movie', 'Special', 'OVA', 'ONA', 'Music'];
	const STATUSES = ['Any Status', 'Finished', 'Releasing', 'Not Yet Released', 'Cancelled'];
	const ORIGINS = ['Any Origin', 'Japan', 'South Korea', 'China', 'Taiwan'];
	const AUDIO = ['Any Audio', 'Sub', 'Dub', 'Sub & Dub'];
	const RATINGS = ['Any Rating', 'G', 'PG', 'PG-13', 'R', 'R+', 'Rx'];
	const SORTS = ['Popularity', 'Score', 'Year'];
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
			.filter(Boolean);

	let q = $state(params.get('q') ?? '');
	let expanded = $state(false);

	// Mobile edits stay local until Apply, the way the original's form behaves.
	let draft = $state<Record<string, string>>({});

	$effect(() => {
		const snapshot: Record<string, string> = {};
		for (const key of [
			'genre',
			'tag',
			'year',
			'status',
			'format',
			'season',
			'country',
			'audio',
			'rating',
			'studio',
			'character',
			'staff',
			'sort'
		])
			snapshot[key] = params.get(key) ?? '';
		draft = snapshot;
		q = params.get('q') ?? '';
	});

	function navigate(next: URLSearchParams) {
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', '0');
		goto(`/search?${next.toString()}`, { keepFocus: true, noScroll: true });
	}

	function setValues(key: string, list: string[]) {
		const next = new URLSearchParams(params);
		if (list.length) next.set(key, list.join(','));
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
		next.set('limit', String(PAGE_SIZE));
		next.set('offset', String((n - 1) * PAGE_SIZE));
		goto(`/search?${next.toString()}`);
	};

	const resetAll = () => goto('/search', { keepFocus: true });

	const submitQuery = (event: Event) => {
		event.preventDefault();
		const next = new URLSearchParams(params);
		if (q) next.set('q', q);
		else next.delete('q');
		navigate(next);
	};

	/* ------------------------------------------------------------- mobile -- */

	const draftList = (key: string) =>
		(draft[key] ?? '')
			.split(',')
			.map((v) => v.trim())
			.filter(Boolean);

	const setDraft = (key: string, list: string[]) => {
		draft = { ...draft, [key]: list.join(',') };
	};

	const setDraftSingle = (key: string, list: string[]) => {
		const value = list[0] ?? '';
		draft = { ...draft, [key]: value === ANY_LABELS[key] ? '' : value };
	};

	const originValue = (label: string) =>
		({ Japan: 'JP', 'South Korea': 'KR', China: 'CN', Taiwan: 'TW' })[label] ?? label;
	const originLabel = (value: string) =>
		({ JP: 'Japan', KR: 'South Korea', CN: 'China', TW: 'Taiwan' })[value] ?? value;

	function applyDraft() {
		const next = new URLSearchParams();
		if (q) next.set('q', q);
		for (const [key, value] of Object.entries(draft)) if (value) next.set(key, value);
		navigate(next);
	}

	const total = $derived(data.total ?? 0);
	const results = $derived(data.data ?? []);
	const currentPage = $derived(data.page ?? 1);
	const totalPages = $derived(data.totalPages ?? 1);
	const pages = $derived(
		totalPages <= 3 ? Array.from({ length: totalPages }, (_, i) => i + 1) : [1, 2, 3]
	);

	const paginationBtn =
		'flex h-10 w-10 items-center justify-center rounded-full text-sm font-medium transition duration-200';
</script>

<svelte:head>
	<title>Search{params.get('q') ? ` · ${params.get('q')}` : ''} — ReAnime</title>
</svelte:head>

<main class="c-1lw77zl min-h-screen bg-black text-white">
	<h1 class="c-1lw77zl sr-only">Search anime on Re:ANIME</h1>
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
									onclick={applyDraft}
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
				<div class="c-1lw77zl mb-4 flex flex-col gap-4">
					<div class="c-1lw77zl grid grid-cols-2 gap-x-3 gap-y-4">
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
									class="search-input c-1lw77zl block w-full rounded-lg border border-white/5 bg-[#141414] px-4 py-2.5 ps-9 text-sm font-medium text-gray-300 placeholder-gray-500 transition-colors focus:border-primary/50 focus:outline-none"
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
								selected={draftList('genre')}
								onchange={(list) => setDraft('genre', list)}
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
								selected={draftList('tag')}
								onchange={(list) => setDraft('tag', list)}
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
								selected={draftList('year')}
								onchange={(list) => setDraft('year', list)}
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
								selected={draft.status ? [draft.status] : []}
								onchange={(list) => setDraftSingle('status', list)}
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
								selected={draft.format ? [draft.format] : []}
								onchange={(list) => setDraftSingle('format', list)}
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
									selected={draft.sort ? [draft.sort] : ['Popularity']}
									onchange={(list) => setDraftSingle('sort', list)}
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
										selected={draft.season ? [draft.season] : []}
										onchange={(list) => setDraftSingle('season', list)}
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
										selected={draft.country ? [originLabel(draft.country)] : []}
										onchange={(list) => setDraftSingle('country', list.map(originValue))}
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
										selected={draft.audio ? [draft.audio] : []}
										onchange={(list) => setDraftSingle('audio', list)}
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
										selected={draft.rating ? [draft.rating] : []}
										onchange={(list) => setDraftSingle('rating', list)}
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
										selected={draftList('character')}
										onchange={(list) => setDraft('character', list)}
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
										selected={draftList('staff')}
										onchange={(list) => setDraft('staff', list)}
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
										selected={draftList('studio')}
										onchange={(list) => setDraft('studio', list)}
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
							onchange={(list) => setValues('genre', list)}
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
							onchange={(list) => setValues('year', list)}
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
							onchange={(list) => setValues('tag', list)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Character"
							kind="search"
							placeholder="Any"
							searchPlaceholder="Search characters..."
							options={vocabulary.characters ?? []}
							selected={values('character')}
							onchange={(list) => setValues('character', list)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Staff"
							kind="search"
							placeholder="Any"
							searchPlaceholder="Search staff..."
							options={vocabulary.staff ?? []}
							selected={values('staff')}
							onchange={(list) => setValues('staff', list)}
						/>
					</div>

					<div class="c-1lw77zl relative min-w-0">
						<FilterDropdown
							label="Studio"
							kind="search"
							placeholder="Any"
							searchPlaceholder="Search studios..."
							options={vocabulary.studios ?? []}
							selected={values('studio')}
							onchange={(list) => setValues('studio', list)}
						/>
					</div>
				</div>
				<div class="c-1lw77zl w-6 shrink-0"></div>
			</div>

			<div class="c-1lw77zl mt-6 flex h-full w-full flex-row gap-6 px-4">
				<div class="c-1lw77zl hidden min-w-[220px] flex-col gap-4 lg:flex">
					<FilterGroup title="Season">
						{#each [{ value: 'WINTER', label: 'Winter' }, { value: 'SPRING', label: 'Spring' }, { value: 'SUMMER', label: 'Summer' }, { value: 'FALL', label: 'Fall' }] as option (option.value)}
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
						{#each [{ value: 'TV', label: 'TV' }, { value: 'MOVIE', label: 'Movie' }, { value: 'SPECIAL', label: 'Special' }, { value: 'OVA', label: 'OVA' }, { value: 'ONA', label: 'ONA' }, { value: 'MUSIC', label: 'Music' }] as option (option.value)}
							<FilterOption
								type="radio"
								name="radio-format"
								label={option.label}
								checked={(params.get('format') ?? '') === option.value}
								onchange={() => toggleSidebar('format', option.value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Status">
						{#each [{ value: 'FINISHED', label: 'Finished' }, { value: 'RELEASING', label: 'Releasing' }, { value: 'NOT_YET_RELEASED', label: 'Not Yet Released' }, { value: 'CANCELLED', label: 'Cancelled' }] as option (option.value)}
							<FilterOption
								type="radio"
								name="radio-status"
								label={option.label}
								checked={(params.get('status') ?? '') === option.value}
								onchange={() => toggleSidebar('status', option.value)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Origin">
						{#each [{ value: 'JP', label: 'Japan' }, { value: 'KR', label: 'South Korea' }, { value: 'CN', label: 'China' }, { value: 'TW', label: 'Taiwan' }] as option (option.value)}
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
						{#each [{ value: 'SUB', label: 'Sub' }, { value: 'DUB', label: 'Dub' }, { value: 'SUB_DUB', label: 'Sub & Dub' }] as option (option.value)}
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
						{#each ['G', 'PG', 'PG-13', 'R', 'R+', 'Rx'] as rating (rating)}
							<FilterOption
								type="radio"
								name="radio-rating"
								label={rating}
								checked={(params.get('rating') ?? '') === rating}
								onchange={() => toggleSidebar('rating', rating)}
							/>
						{/each}
					</FilterGroup>

					<FilterGroup title="Sort by">
						{#each [{ value: 'popularity', label: 'Popularity' }, { value: 'score', label: 'Score' }, { value: 'year', label: 'Year' }] as option (option.value)}
							<FilterOption
								type="radio"
								name="radio-sort"
								label={option.label}
								checked={(params.get('sort') ?? 'popularity') === option.value}
								onchange={() => setSingle('sort', option.value)}
							/>
						{/each}
					</FilterGroup>
				</div>

				<div class="c-1lw77zl mb-5 h-full w-full">
					<div class="c-1lw77zl flex h-full w-full flex-col">
						<h2 class="c-1lw77zl sr-only">Results</h2>
						<div class="c-1lw77zl mb-4 text-sm text-gray-400">
							<span class="c-1lw77zl tabular-nums">{total.toLocaleString('en-US')}</span> results found
						</div>

						{#if results.length}
							<div
								class="c-1lw77zl grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]"
							>
								{#each results as anime (anime.anime_id)}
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
									<h3 class="c-1lw77zl mb-2 text-xl font-semibold text-white/90">
										No Results Found
									</h3>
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
									{#each pages as n (n)}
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
</main>
