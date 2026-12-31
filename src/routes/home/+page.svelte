<script lang="ts">
	import RankedName from '$lib/components/RankedName.svelte';
	import RankTag from '$lib/components/RankTag.svelte';
	import { rankColor } from '$lib/rank';
	import '$lib/vendor/ranked-name.css';
	import Avatar from '$lib/components/Avatar.svelte';
	import { page } from '$app/state';
	import Hero from '$lib/components/Hero.svelte';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import ScheduleWidget from '$lib/components/ScheduleWidget.svelte';
	import NoticeBanner from '$lib/components/NoticeBanner.svelte';
	import TopTrending from '$lib/components/TopTrending.svelte';
	import ThemedRail from '$lib/components/ThemedRail.svelte';
	import AnimeRows from '$lib/components/AnimeRows.svelte';
	import { get, titleOf } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import { hires, tmdb } from '$lib/img';
	import { invalidateAll } from '$app/navigation';
	import { ui, toasts } from '$lib/stores/app.svelte';
	import { onMount } from 'svelte';
	import { allLocalProgress, clearLocalProgress } from '$lib/player-v1/progress';
	import { dragScroll } from '$lib/actions/drag-scroll';

	const data = $derived(page.data as any);

	// The hero paints its banner as a CSS background, so the browser only finds it
	// after the stylesheet and markup are parsed. Preloading the first slide's art
	// is the difference between a 2 s and a 20 s LCP on a throttled phone.

	type Row = { data: any[]; next_cursor: string | null; has_more: boolean };

	let removed = $state<string[]>([]);
	let pendingRemove = $state<{ id: string; title: string } | null>(null);
	let lang = $state<'all' | 'sub' | 'dub'>('all');
	// Fluid aside: hiding it (or expanding the schedule widget) animates the
	// column width via --aside-w in app.css; the rows glide instead of jumping.
	let asideHidden = $state(false);
	let scheduleExpanded = $state(false);

	const firstRow = (items: any[] | undefined, cursor: string | null): Row => ({
		data: items ?? [],
		next_cursor: cursor,
		has_more: Boolean(cursor)
	});

	/** "Attack on Titan Season 2" and "Attack on Titan" are one series, not neighbours. */
	const seriesRoot = (title: any): string => {
		const text = String(title?.english || title?.romaji || title?.native || '');
		return text
			.split(/[:\u2013\u2014]/)[0]
			.replace(/\b(season|part|cour|final season)\b.*$/i, '')
			.replace(/\b(ii|iii|iv|v)\b$/i, '')
			.trim()
			.toLowerCase();
	};

	let latestPages = $state<Row[]>([
		firstRow(data.homeData?.latest_aired, data.homeData?.latest_aired_cursor ?? null)
	]);
	let latestIndex = $state(0);

	let freshPages = $state<Row[]>([
		firstRow(data.homeData?.new_on_site, data.homeData?.new_on_site_cursor ?? null)
	]);
	let freshIndex = $state(0);

	let upcomingPages = $state<Row[]>([
		firstRow(data.homeData?.upcoming, data.homeData?.upcoming_cursor ?? null)
	]);
	let upcomingIndex = $state(0);

	const latestRows = $derived(latestPages[latestIndex]?.data ?? []);
	const freshRows = $derived(freshPages[freshIndex]?.data ?? []);
	const upcomingRows = $derived(upcomingPages[upcomingIndex]?.data ?? []);

	const watching = $derived(
		(data.watching ?? []).filter((row: any) => !removed.includes(row.continueId))
	);

	/** Empty `lang`/`server` are left off: the watch page fills them from its own defaults. */
	const continueHref = (row: any) => {
		const q = new URLSearchParams({ ep: String(row.episodeId) });
		if (row.language) q.set('lang', row.language);
		if (row.server) q.set('server', row.server);
		return `/watch/${row.animeId}?${q.toString()}`;
	};

	/**
	 * Signed-out viewers have no server row to read, so the rail is rebuilt from this
	 * device: every `project_r_progress:` entry, newest first, one per anime.
	 */
	let guestWatching = $state<
		{
			continueId: string;
			animeId: string;
			episodeId: string;
			language?: string;
			server?: string;
			progress: number;
			anime: any;
		}[]
	>([]);

	/** Signed in reads the server rows; signed out reads this device. */
	const continueRows = $derived(watching.length ? watching : guestWatching);
	const pool = $derived([...latestRows, ...freshRows, ...upcomingRows]);
	let winterRows = $state<any[]>([]);
	// The rail used to grep the sixty titles already on screen for the word "winter",
	// which found two. The catalogue knows seventy-one; ask it for the season instead.
	onMount(async () => {
		const res = await fetch('/api/v1/search?season=WINTER&sort=popularity&limit=20').catch(
			() => null
		);
		const body = res && res.ok ? await res.json().catch(() => null) : null;
		const rows = (body?.results ?? []) as any[];
		if (rows.length) winterRows = rows;
	});
	let fanRows = $state<any[]>([]);
	// Same fault as the winter rail: the genre was matched against the sixty titles on
	// screen, so the rail could open with two cards. The tag is chosen from those counts
	// and the rows come from the catalogue's own genre query.
	const fanTags = ['Isekai', 'Romance', 'Comedy', 'Action', 'Fantasy', 'Slice of Life', 'Sci-Fi'];
	onMount(async () => {
		const count = (tag: string) =>
			pool.filter((a: any) =>
				(a.genres ?? []).some((g: string) => g.toLowerCase() === tag.toLowerCase())
			).length;
		fanTag = fanTags.find((tag) => count(tag) >= 8) ?? 'Action';
		fanTitle = `Fan Favorite ${fanTag}`;
		const [byGenre, overall] = await Promise.all([
			fetch(`/api/v1/search?genre=${encodeURIComponent(fanTag)}&sort=popularity&limit=20`)
				.then((r) => (r.ok ? r.json() : null))
				.catch(() => null),
			fetch('/api/v1/search?sort=popularity&limit=20')
				.then((r) => (r.ok ? r.json() : null))
				.catch(() => null)
		]);
		const rows = (byGenre?.results ?? []) as any[];
		fanRows = rows.length >= 4 ? rows : ((overall?.results ?? []) as any[]);
	});
	const isekaiRows = $derived(
		pool
			.filter(
				(a: any) =>
					(a.genres ?? []).some((g: string) => /isekai/i.test(g)) ||
					/isekai|reincarnat|other world/i.test(`${a.title?.english ?? ''} ${a.description ?? ''}`)
			)
			.slice(0, 20)
	);

	const step = async (
		pages: Row[],
		index: number,
		path: string,
		apply: (next: Row[], at: number) => void
	) => {
		if (index + 1 < pages.length) {
			apply(pages, index + 1);
			return;
		}
		const current = pages[index];
		if (!current?.next_cursor) return;
		const res = await fetch(`${path}&cursor=${encodeURIComponent(current.next_cursor)}`);
		if (!res.ok) return;
		const page = (await res.json()) as Row;
		apply([...pages, page], index + 1);
	};

	const latestNext = () =>
		step(
			latestPages,
			latestIndex,
			'/api/v1/home/latest-aired?limit=12&lang=' + lang,
			(pages, at) => {
				latestPages = pages;
				latestIndex = at;
			}
		);
	const latestPrev = () => {
		latestIndex = Math.max(0, latestIndex - 1);
	};
	const freshNext = () =>
		step(freshPages, freshIndex, '/api/v1/home/new-on-site?limit=12', (pages, at) => {
			freshPages = pages;
			freshIndex = at;
		});
	const freshPrev = () => {
		freshIndex = Math.max(0, freshIndex - 1);
	};
	const upcomingNext = () =>
		step(upcomingPages, upcomingIndex, '/api/v1/home/upcoming?limit=12', (pages, at) => {
			upcomingPages = pages;
			upcomingIndex = at;
		});
	const upcomingPrev = () => {
		upcomingIndex = Math.max(0, upcomingIndex - 1);
	};

	const setLang = async (next: 'all' | 'sub' | 'dub') => {
		lang = next;
		const res = await fetch(`/api/v1/home/latest-aired?limit=12&lang=${next}`);
		if (!res.ok) return;
		latestPages = [(await res.json()) as Row];
		latestIndex = 0;
	};

	let fanTitle = $state('Fan Favorite Isekai');
	let fanTag = $state('Isekai');
	let becauseRows = $state<any[]>([]);
	let becauseTitle = $state('');
	onMount(async () => {
		// A guest has no watchlist to read, and asking for one drew a 401 on every visit. The
		// recommendation rail can wait a moment for the shell's answer; a signed-in member
		// still gets it, and the api client refuses the call for anyone else.
		for (let i = 0; i < 20 && !session.ready; i++) await new Promise((r) => setTimeout(r, 50));
		const body = await get<{ entries?: any[]; watchlist?: any[] }>('/api/v1/watchlist').catch(
			() => null
		);
		const entries = (body?.entries ?? body?.watchlist ?? []) as any[];
		const completed = entries
			.filter((e) => /completed/i.test(String(e.status ?? e.folder ?? '')) && e.anime)
			.sort((a, b) => +new Date(b.updated_at ?? 0) - +new Date(a.updated_at ?? 0))[0];
		const latest =
			completed ??
			entries
				.filter((e) => e.anime)
				.sort((a, b) => +new Date(b.updated_at ?? 0) - +new Date(a.updated_at ?? 0))[0];
		if (!latest?.anime) return;
		const seed = latest.anime;
		becauseTitle = `Because you watched ${titleOf(seed, ui.romajiTitles)}`;
		const sameSeries = seriesRoot(seed.title);
		const usable = (row: any) =>
			row?.anime_id && row.anime_id !== seed.anime_id && seriesRoot(row.title) !== sameSeries;
		const recRes = await fetch(
			`/api/v1/anime/${encodeURIComponent(seed.anime_id)}/recommendations`
		).catch(() => null);
		const recBody = recRes && recRes.ok ? await recRes.json().catch(() => null) : null;
		const recs = ((recBody?.recommendations ?? []) as any[]).filter(usable);
		// A rail holding the title you just finished is not a recommendation. When the
		// server has no neighbours, the catalogue's own genre matches answer instead.
		const seeds = new Set((seed.genres ?? []).map((g: string) => g.toLowerCase()));
		const neighbours = pool
			.filter(usable)
			.map((a: any) => ({
				row: a,
				score: (a.genres ?? []).filter((g: string) => seeds.has(g.toLowerCase())).length
			}))
			.filter((x) => x.score > 0)
			.sort((a, b) => b.score - a.score || (b.row.popularity ?? 0) - (a.row.popularity ?? 0))
			.map((x) => x.row);
		const seen = new Set<string>();
		becauseRows = [...recs, ...neighbours]
			.filter((row) => (seen.has(row.anime_id) ? false : (seen.add(row.anime_id), true)))
			.slice(0, 20);
	});
	onMount(() => {
		if (data.user) return;
		const seen = new Set<string>();
		const rows = allLocalProgress().filter((row) => {
			if (seen.has(row.animeId)) return false;
			seen.add(row.animeId);
			return true;
		});
		if (!rows.length) return;
		void Promise.all(
			rows.slice(0, 10).map(async (row) => {
				const res = await fetch(`/api/v1/anime/${encodeURIComponent(row.animeId)}`).catch(
					() => null
				);
				if (!res?.ok) return null;
				const payload = await res.json().catch(() => null);
				const anime = payload?.anime ?? payload;
				if (!anime?.title) return null;
				const pct = row.duration > 0 ? Math.min(100, (row.currentTime / row.duration) * 100) : 0;
				return {
					continueId: `guest:${row.animeId}`,
					animeId: row.animeId,
					episodeId: row.episodeId,
					language: row.language,
					server: row.server,
					progress: pct,
					currentTime: row.currentTime,
					duration: row.duration,
					anime
				};
			})
		).then((built) => {
			guestWatching = built.filter(Boolean) as typeof guestWatching;
		});
	});

	async function removeContinue(id: string) {
		if (id.startsWith('guest:')) {
			const animeId = id.slice('guest:'.length);
			clearLocalProgress(animeId);
			guestWatching = guestWatching.filter((row) => row.animeId !== animeId);
			removed = [...removed, id];
			return;
		}
		removed = [...removed, id];
		// A hidden row is not a deleted row. The request used to be fire-and-forget, so a
		// failure left the card gone until the next reload brought it back.
		const res = await fetch(`/api/v1/watch/progress?id=${id}`, { method: 'DELETE' }).catch(
			() => null
		);
		if (!res?.ok) {
			removed = removed.filter((row) => row !== id);
			toasts.push('Could not remove that', 'Check your connection and try again.', 'error');
			return;
		}
		await invalidateAll();
	}

	const clock = (seconds: number) =>
		`${Math.floor((seconds ?? 0) / 60)}:${String(Math.floor((seconds ?? 0) % 60)).padStart(2, '0')}`;
</script>

<svelte:head>
	<title>Watch Latest Anime Episodes Free in HD | CloudHub</title>
	<meta
		name="description"
		content="Watch free anime online in HD. Stream the latest seasonal hits, classic series, and everything in between — with no ads, no clutter, just anime."
	/>
</svelte:head>

<div class="-mt-16 pb-8 text-white">
	<h1 class="sr-only">Watch the latest anime episodes free on CloudHub</h1>

	<Hero slides={data.hero?.length ? data.hero : (data.homeData?.trending ?? [])} />

	<div
		class="home-fluid-grid grid grid-cols-1 gap-6 px-4 sm:px-6"
		style="--aside-w: {asideHidden ? '0px' : scheduleExpanded ? '400px' : '320px'}"
	>
		<div class="min-w-0 space-y-8">
			{#if asideHidden}
				<div class="flex justify-end">
					<button
						type="button"
						onclick={() => (asideHidden = false)}
						class="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
						>Show panel</button
					>
				</div>
			{/if}
			<NoticeBanner notice={data.notice} />

			{#if continueRows.length}
				<section>
					<div class="mb-5 flex items-center justify-between">
						<div class="flex items-center gap-3">
							<div class="h-6 w-1 rounded-full bg-primary"></div>
							<h2
								class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl"
							>
								Continue Watching
							</h2>
						</div>
						<a
							href="/continue-watching"
							class="text-sm font-medium text-gray-400 transition-colors hover:text-white"
							>View all →</a
						>
					</div>

					{#if continueRows.length}
						<div
							class="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
							use:dragScroll
						>
							{#each continueRows as row, __key (row.continueId + ':' + __key)}
								<div class="w-[72%] shrink-0 sm:w-[48%] md:w-[34%] lg:w-[28%]">
									<a href={continueHref(row)} class="group/cw relative block select-none">
										<div class="relative cursor-pointer">
											<div class="relative aspect-video overflow-hidden rounded-md">
												<img
													loading="eager"
													decoding="async"
													src={row.anime?.cover_image?.large || row.anime?.banner_image || ''}
													class="h-full w-full transform object-cover transition-transform duration-300 group-hover/cw:scale-105"
													alt={row.anime ? titleOf(row.anime, ui.romajiTitles) : ''}
												/>
												<div
													class="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity duration-300 group-hover/cw:opacity-100"
												>
													<span class="rounded-full bg-white p-2 shadow-md" aria-hidden="true">
														<svg
															class="h-6 w-6 text-gray-800"
															fill="currentColor"
															viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg
														>
													</span>
												</div>
												<div
													class="absolute top-2 left-2 rounded bg-black/70 px-2 py-1 text-sm text-white"
												>
													EP {row.episodeId}
												</div>
												<button
													type="button"
													class="absolute top-2 right-2 rounded-md bg-black/70 p-1.5 text-white transition-[background-color,color,opacity] duration-300 hover:bg-white hover:text-black md:opacity-0 md:group-hover/cw:opacity-100"
													aria-label="Remove from continue watching"
													onclick={(e) => {
														e.preventDefault();
														e.stopPropagation();
														pendingRemove = {
															id: row.continueId,
															title: row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId
														};
													}}
												>
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														class="size-3.5"
														aria-hidden="true"><use href="#pr-icon-x"></use></svg
													>
												</button>
												<div class="absolute right-0 bottom-0 left-0 h-1 bg-gray-600">
													<div
														class="h-full bg-red-600"
														style="width:{Math.min(100, row.progress ?? 0)}%"
													></div>
												</div>
												<div
													class="absolute right-2 bottom-2 rounded bg-black/70 px-2 py-1 text-sm text-white"
												>
													{clock(row.currentTime)}/{clock(row.duration)}
												</div>
											</div>
											<h3 class="mt-2 truncate text-sm font-medium text-white" data-anime-title="">
												{row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId}
											</h3>
										</div></a
									>
								</div>
							{/each}
						</div>
					{:else}
						<p
							class="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-sm text-zinc-500"
						>
							Nothing in progress. Pick something from <a
								class="text-primary hover:underline"
								href="/search">search</a
							> and it shows up here.
						</p>
					{/if}
				</section>
				{#if becauseRows.length}<ThemedRail
						title={becauseTitle}
						subtitle="More like this"
						rows={becauseRows}
					/>{/if}
			{/if}

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">
							Latest Episodes
						</h2>
					</div>
					<div class="flex items-center gap-0 sm:gap-4">
						<div class="flex items-center gap-1 text-sm font-medium">
							{#each ['all', 'sub', 'dub'] as name}
								<button
									class="rounded px-1 py-0.5 capitalize transition-colors sm:px-2 {lang === name
										? 'text-primary'
										: 'text-gray-400 hover:text-white'}"
									onclick={() => setLang(name as 'all' | 'sub' | 'dub')}>{name}</button
								>
							{/each}
						</div>
						<div class="flex items-center gap-1">
							<button
								class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
								aria-label="Previous latest episodes"
								disabled={latestIndex === 0}
								onclick={latestPrev}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									class="size-4"><path d="m15 18-6-6 6-6"></path></svg
								>
							</button>
							<button
								class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
								aria-label="Next latest episodes"
								disabled={!latestPages[latestIndex]?.has_more}
								onclick={latestNext}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									class="size-4"><path d="m9 18 6-6-6-6"></path></svg
								>
							</button>
						</div>
					</div>
				</div>

				<div class="relative">
					<AnimeRows rows={latestRows} />
				</div>
			</section>

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">
							New on Site
						</h2>
					</div>
					<div class="flex items-center gap-1">
						<button
							class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
							aria-label="Previous new on site"
							disabled={freshIndex === 0}
							onclick={freshPrev}
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-chevron-left size-4"
								><path d="m15 18-6-6 6-6"></path></svg
							>
						</button>
						<button
							class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
							aria-label="Next new on site"
							disabled={!freshPages[freshIndex]?.has_more}
							onclick={freshNext}
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-chevron-right size-4"
								><path d="m9 18 6-6-6-6"></path></svg
							>
						</button>
					</div>
				</div>
				<AnimeRows rows={freshRows} />
			</section>

			<section>
				<div class="mb-5 flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="h-6 w-1 rounded-full bg-primary"></div>
						<h2 class="relative inline-flex items-center text-xl font-bold text-white sm:text-2xl">
							Upcoming
						</h2>
					</div>
					<div class="flex items-center gap-1">
						<button
							class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
							aria-label="Previous upcoming"
							disabled={upcomingIndex === 0}
							onclick={upcomingPrev}
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-chevron-left size-4"
								><path d="m15 18-6-6 6-6"></path></svg
							>
						</button>
						<button
							class="flex size-7 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-white/40 disabled:pointer-events-none disabled:opacity-30"
							aria-label="Next upcoming"
							disabled={!upcomingPages[upcomingIndex]?.has_more}
							onclick={upcomingNext}
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="lucide-icon lucide lucide-chevron-right size-4"
								><path d="m9 18 6-6-6-6"></path></svg
							>
						</button>
					</div>
				</div>
				<AnimeRows rows={upcomingRows} />
			</section>
			<ThemedRail
				title="Best Winter Anime"
				subtitle="Cold nights, warm screens"
				rows={winterRows}
			/>
			<ThemedRail title={fanTitle} subtitle="Another world, another binge" rows={fanRows} />
		</div>

		<div
			class="hidden space-y-6 md:block lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:pb-2"
		>
			<div class="flex justify-end max-lg:hidden">
				<button
					type="button"
					onclick={() => (asideHidden = true)}
					class="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
					>Hide panel</button
				>
			</div>
			<TopTrending initial={data.homeData?.trending ?? []} />

			<ScheduleWidget days={data.schedule ?? []} bind:expanded={scheduleExpanded} />

			{#if (data.posts ?? []).length}
				<section class="hud-panel c-1asbupe">
					<span class="hud-corner hud-corner-tl c-1asbupe" aria-hidden="true"></span>
					<span class="hud-corner hud-corner-br c-1asbupe" aria-hidden="true"></span>
					<span class="hud-vents c-1asbupe" aria-hidden="true"></span>
					<div class="relative z-[1]">
						<div class="w-full text-white">
							<div class="posts-head flex items-end justify-between c-g475fm">
								<h2 class="pb-3 text-xl font-bold tracking-tight text-white/90">Top Posts</h2>
								<a href="/community" class="view-more pb-3 c-g475fm" aria-label="View more posts"
									>View more <svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="lucide-icon lucide lucide-chevron-right size-3.5 shrink-0"
										><path d="m9 18 6-6-6-6"></path></svg
									></a
								>
							</div>
							<div class="flex flex-col gap-3">
								{#each (data.posts ?? []).slice(0, 6) as item, i (item.id)}
									<article class="post-item c-g475fm">
										<a
											class="post-enter block c-g475fm"
											href="/community/{item.slug}"
											style="animation-delay: {i * 45}ms"
										>
											<div class="post-top c-g475fm">
												<div class="post-head c-g475fm">
													<span class="flex min-w-0 items-center gap-1.5"
														><span class="post-tag c-g475fm">{item.category}</span></span
													>
													<span class="post-stats c-g475fm">
														<span class="post-stat c-g475fm"
															><svg
																xmlns="http://www.w3.org/2000/svg"
																width="24"
																height="24"
																viewBox="0 0 24 24"
																fill="none"
																stroke="currentColor"
																stroke-width="2"
																stroke-linecap="round"
																stroke-linejoin="round"
																aria-hidden="true"
																class="lucide-icon lucide lucide-arrow-big-up size-3.5"
																><path
																	d="M9 19a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-6a1 1 0 0 1 1-1h3.293a.707.707 0 0 0 .5-1.207l-7.086-7.086a1 1 0 0 0-1.414 0l-7.086 7.086a.707.707 0 0 0 .5 1.207H8a1 1 0 0 1 1 1z"
																></path></svg
															>
															{item.votes}</span
														>
														<span class="post-stat c-g475fm"
															><svg
																xmlns="http://www.w3.org/2000/svg"
																width="24"
																height="24"
																viewBox="0 0 24 24"
																fill="none"
																stroke="currentColor"
																stroke-width="2"
																stroke-linecap="round"
																stroke-linejoin="round"
																aria-hidden="true"
																class="lucide-icon lucide lucide-message-square size-3"
																><path
																	d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"
																></path></svg
															>
															{item.comments}</span
														>
													</span>
												</div>
												<h3 class="post-title c-g475fm">{item.title}</h3>
												<p class="post-excerpt c-g475fm">{item.content}</p>
											</div>
											<div class="post-host c-g475fm">
												<div class="relative size-6 shrink-0">
													{#if item.author_avatar}
														<Avatar
															src={item.author_avatar}
															alt={item.author}
															frame={item.author_frame}
															size={24}
														/>
													{:else}
														<span
															class="flex size-full items-center justify-center rounded-full border border-white/10 bg-zinc-800 text-[10px] font-bold text-gray-400"
															>{item.author.slice(0, 2).toUpperCase()}</span
														>
													{/if}
												</div>
												<div class="post-host-txt c-g475fm">
													<span class="post-host-name c-g475fm"
														><span class="min-w-0 truncate"
															><RankedName
																name={item.author}
																level={item.author_level ?? 1}
																color={item.author_rn_color || rankColor(item.author_level)}
																cls={item.author_plate ? `rn-th-${item.author_plate}` : ''}
																delay={item.author_rn_delay}
															/>
															<RankTag level={item.author_level ?? 1} size="xs" /></span
														></span
													>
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
			{/if}
		</div>
	</div>
</div>

<ConfirmDialog
	open={Boolean(pendingRemove)}
	title="Remove from Continue Watching?"
	message={`Are you sure you want to remove ${pendingRemove?.title ?? 'this title'} from your continue watching list?`}
	confirmLabel="Remove"
	cancelLabel="Cancel"
	oncancel={() => (pendingRemove = null)}
	onconfirm={() => {
		const target = pendingRemove;
		pendingRemove = null;
		if (target) void removeContinue(target.id);
	}}
/>
