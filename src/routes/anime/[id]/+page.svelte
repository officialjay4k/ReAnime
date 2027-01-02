<script lang="ts">
	import { page } from '$app/state';
	import { cleanText } from '$lib/utils/text';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import ShareDialog from '$lib/components/ShareDialog.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import RankedName from '$lib/components/RankedName.svelte';
	import RankTag from '$lib/components/RankTag.svelte';
	import { rankColor } from '$lib/rank';
	import { relationLabel as labelOf, relationBaseTitle } from '$lib/relations';
	import { titleOf, post, del } from '$lib/api';
	import { ui, toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { dragScroll } from '$lib/actions/drag-scroll';
	import { menuGlass } from '$lib/glass';

	const data = $derived(page.data as any);
	const anime = $derived(data.anime);
	const title = $derived(anime ? titleOf(anime, ui.romajiTitles) : '');

	const DESCRIPTION_LIMIT = 150;
	const TAB_META = [
		{ id: 0, label: 'Overview' },
		{ id: 1, label: 'Cast' },
		{ id: 2, label: 'Related' },
		{ id: 3, label: 'Recommendations' }
	];

	const signedIn = $derived(Boolean(session.user));
	let trailerOpen = $state(false);
	const flags = $derived(data.flags ?? { canWatch: true, canRequest: false, upcoming: false });
	const requests = $derived(
		data.requests ?? { requested: false, request_rank: 0, request_count: 0 }
	);
	let requested = $state<{ done: boolean; rank: number }>({ done: false, rank: 0 });
	let requestBusy = $state(false);
	const requestDone = $derived(Boolean(requests.requested || requested.done));
	const requestRank = $derived(requests.requested ? requests.request_rank : requested.rank);

	async function askForTitle() {
		if (requestBusy || requestDone) return;
		requestBusy = true;
		try {
			const body = await post<{ requestRank?: number }>(`/api/v1/requests/${anime.anime_id}`, {});
			requested = { done: true, rank: body.requestRank ?? 0 };
			toasts.push(
				'Requested',
				`${title} is in the queue. You are #${body.requestRank ?? 0}.`,
				'success'
			);
		} catch {
			toasts.push('Request', 'Could not send your request. Try again.', 'error');
		} finally {
			requestBusy = false;
		}
	}

	let readMore = $state(false);
	let tab = $state(0);
	let panelFrame = $state<HTMLDivElement | null>(null);
	let panelHost = $state<HTMLDivElement | null>(null);
	let indicator = $state<HTMLDivElement | null>(null);
	let tabsEl = $state<HTMLDivElement | null>(null);

	/** `1999-10-20` style date from AniList's `{year, month, day}`. */
	function isoDate(value: any): string {
		if (!value?.year) return 'N/A';
		const month = String(value.month ?? 1).padStart(2, '0');
		const day = String(value.day ?? 1).padStart(2, '0');
		return `${value.year}-${month}-${day}`;
	}

	const seasonLabel = $derived(
		anime?.season
			? `${anime.season.charAt(0)}${anime.season.slice(1).toLowerCase()} ${anime.season_year ?? ''}`.trim()
			: 'N/A'
	);

	/** Upstream renders the description's `<br>` as paragraph breaks. */
	const description = $derived(cleanText(anime?.description));

	const tags = $derived(
		[...(anime?.tags ?? [])]
			.filter((t: any) => !t.is_general_spoiler && !t.is_media_spoiler && !t.is_adult)
			.sort((a: any, b: any) => (b.rank ?? 0) - (a.rank ?? 0))
	);
	const spoilerTags = $derived(
		(anime?.tags ?? []).filter((t: any) => t.is_general_spoiler || t.is_media_spoiler)
	);
	let showSpoilers = $state(false);

	const SEASON_RANK: Record<string, number> = { WINTER: 1, SPRING: 2, SUMMER: 3, FALL: 4 };

	/** Same ordering as the reference deck: year, then winter→fall, then id. */
	const relations = $derived<any[]>(
		[...(anime?.relations ?? [])].sort(
			(a: any, b: any) =>
				(Number(a.season_year) || 0) - (Number(b.season_year) || 0) ||
				(SEASON_RANK[String(a.season ?? '').toUpperCase()] ?? 5) -
					(SEASON_RANK[String(b.season ?? '').toUpperCase()] ?? 5) ||
				String(a.anime_id).localeCompare(String(b.anime_id))
		)
	);
	/** Reference deck: the twelve entries around the current one, not just the first twelve. */
	const relationCards = $derived.by(() => {
		if (relations.length <= 12) return relations;
		const index = relations.findIndex((r: any) => r.anime_id === anime?.anime_id);
		const start = index >= 12 ? Math.min(index - 11, relations.length - 12) : 0;
		return relations.slice(start, start + 12);
	});
	let showAllRelations = $state(false);

	/** Season deck label: numbered seasons for TV entries, otherwise the format. */
	const relatedBase = $derived(
		relationBaseTitle(
			relations.map((r: any) => titleOf(r, false)),
			titleOf(anime ?? {}, false)
		)
	);

	function relationLabel(rel: any): string {
		return labelOf(titleOf(rel, false), relatedBase, String(rel.format ?? 'TV').toUpperCase());
	}

	const RELATED_SEGMENTS = [
		{ id: 'all', label: 'All', match: (_r: any) => true },
		{ id: 'tv', label: 'TV', match: (r: any) => r.format === 'TV' },
		{ id: 'movies', label: 'Movies', match: (r: any) => r.format === 'MOVIE' },
		{
			id: 'ova',
			label: 'OVA & Specials',
			match: (r: any) => ['OVA', 'SPECIAL', 'ONA', 'TV_SHORT'].includes(r.format)
		}
	];

	let relatedSegment = $state('all');
	let relatedLimit = $state(24);

	/** The reference only grows a Related tab once the overview deck is truncated. */
	const tabs = $derived(TAB_META.filter((t) => t.id !== 2 || relations.length > 12));
	let segmentThumb = $state<HTMLDivElement | null>(null);
	let segmentBar = $state<HTMLDivElement | null>(null);

	/** The reference hides the segment bar unless three or more buckets are populated. */
	const segments = $derived(
		RELATED_SEGMENTS.filter((seg) => relations.filter((r: any) => seg.match(r)).length > 0)
	);

	const relatedCounts = $derived(
		Object.fromEntries(
			RELATED_SEGMENTS.map((seg) => [seg.id, relations.filter((r: any) => seg.match(r)).length])
		) as Record<string, number>
	);

	const relatedFiltered = $derived(
		relatedSegment === 'all'
			? relations
			: relations.filter((rel: any) =>
					RELATED_SEGMENTS.find((seg) => seg.id === relatedSegment)?.match(rel)
				)
	);

	function moveSegmentThumb() {
		if (!segmentBar || !segmentThumb) return;
		const buttons = segmentBar.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
		const button = buttons[segments.findIndex((seg) => seg.id === relatedSegment)];
		if (!button) return;
		segmentThumb.style.width = `${button.offsetWidth}px`;
		segmentThumb.style.transform = `translateX(${button.offsetLeft}px)`;
		segmentThumb.classList.add('is-ready');
	}

	$effect(() => {
		relatedSegment;
		tab;
		requestAnimationFrame(moveSegmentThumb);
	});

	/** Recommendations arrive card-shaped under different key names. */
	function asCard(rec: any) {
		return {
			...rec,
			anime_id: rec.id,
			episodes: rec.episodeCount ?? rec.episodes ?? 0,
			rating: rec.rating ?? '',
			duration: parseInt(String(rec.duration ?? '0'), 10) || 0
		};
	}

	const externalLinks = $derived(
		[
			anime?.anilist_id
				? { label: 'AniList', url: `https://anilist.co/anime/${anime.anilist_id}` }
				: null,
			anime?.mal_id
				? { label: 'MyAnimeList', url: `https://myanimelist.net/anime/${anime.mal_id}` }
				: null
		].filter(Boolean) as { label: string; url: string }[]
	);

	const info = $derived(
		anime
			? [
					['Type', anime.type ?? 'N/A'],
					['Episodes', anime.episodes_total ? String(anime.episodes_total) : 'N/A'],
					['Duration', anime.duration ? `${anime.duration} min` : 'N/A'],
					['Status', anime.status ?? 'N/A'],
					['Start Date', isoDate(anime.start_date)],
					['Season', seasonLabel]
				]
			: []
	);

	const metaPills = $derived(
		anime
			? [
					anime.format,
					anime.episodes_total
						? `${anime.episodes_total} episode${anime.episodes_total === 1 ? '' : 's'}`
						: null,
					anime.duration ? `${anime.duration} min` : null,
					anime.status,
					anime.season ? seasonLabel : null
				].filter(Boolean)
			: []
	);

	let characters = $state<any[]>([]);
	let languages = $state<string[]>([]);
	let language = $state('Japanese');
	let languageMenu = $state(false);
	let castLoaded = $state(false);
	let castLoading = $state(false);
	let castLimit = $state(18);
	let recommendations = $state<any[]>([]);
	let recsLoaded = $state(false);
	let recsLoading = $state(false);
	let watchlistMenu = $state(false);
	let savedStatus = $state<string | null>(null);
	let notifyMenu = $state(false);
	let notifyMode = $state<'off' | 'new' | 'all'>('off');
	$effect(() => {
		if (!anime?.anime_id) return;
		// Both of these are account state; asking signed out is a guaranteed 401.
		if (!session.user) return;
		let live = true;
		fetch('/api/v1/watchlist', { credentials: 'include' })
			.then((res) => res.json())
			.then(
				(res: {
					watchlist?: { anime_id: string; status: string }[];
					data?: { anime_id: string; status: string }[];
				}) => {
					if (!live) return;
					const rows = res.watchlist ?? res.data ?? [];
					savedStatus = rows.find((r) => r.anime_id === anime.anime_id)?.status ?? null;
				}
			)
			.catch(() => {});
		fetch(`/api/v1/user/anime-notify?anime_id=${encodeURIComponent(anime.anime_id)}`, {
			credentials: 'include'
		})
			.then((r) => (r.ok ? r.json() : null))
			.then((res: { mode?: 'off' | 'new' | 'all' } | null) => {
				if (live && res?.mode) notifyMode = res.mode;
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	});

	async function setNotify(mode: 'off' | 'new' | 'all') {
		notifyMode = mode;
		notifyMenu = false;
		try {
			await post('/api/v1/user/anime-notify', { anime_id: anime.anime_id, mode });
			toasts.push(
				'Notifications',
				mode === 'off'
					? 'Muted for this anime.'
					: mode === 'new'
						? 'Notifying on new episodes.'
						: 'Notifying on every episode.',
				'success'
			);
		} catch {
			toasts.push('Notifications', 'Could not save that.', 'error');
		}
	}

	// Cast and recommendations are upstream lookups that answer in seconds. Holding
	// them for the session makes a return visit to a title instant instead of slow.
	const castMemo = new Map<string, { characters: any[]; languages: string[] }>();
	const recsMemo = new Map<string, any[]>();

	// A move to another title reuses this component, so anything fetched for the
	// last one has to be dropped or the new page shows the old show's cast and rail.
	let loadedFor = $state('');
	$effect(() => {
		const id = anime?.anime_id ?? '';
		if (!id || id === loadedFor) return;
		loadedFor = id;
		characters = [];
		languages = [];
		recommendations = [];
		castLoaded = false;
		recsLoaded = false;
		castLimit = 18;
		// Preload both rails so the Cast and Recommendations tabs are already populated.
		void loadCast();
		void loadRecs();
	});

	async function loadCast() {
		if (castLoaded || !anime) return;
		castLoaded = true;
		const memo = castMemo.get(anime.anime_id);
		if (memo) {
			characters = memo.characters;
			languages = memo.languages;
			if (languages.length && !languages.includes(language)) language = languages[0];
			return;
		}
		castLoading = true;
		const res = await fetch(`/api/v1/anime/${anime.anime_id}/characters`).catch(() => null);
		if (!res?.ok) {
			// A failed first ask must not latch: reopening the tab retries instead of
			// showing a permanently empty cast.
			castLoaded = false;
			castLoading = false;
			return;
		}
		const body = await res.json().catch(() => null);
		if (!body) {
			castLoaded = false;
			castLoading = false;
			return;
		}
		castLoading = false;
		characters = body.characters ?? [];
		languages = body.languages ?? [];
		castMemo.set(anime.anime_id, { characters, languages });
		if (languages.length && !languages.includes(language)) language = languages[0];
	}

	async function loadRecs() {
		if (recsLoaded || !anime) return;
		recsLoaded = true;
		const memo = recsMemo.get(anime.anime_id);
		if (memo) {
			recommendations = memo;
			return;
		}
		recsLoading = true;
		const res = await fetch(`/api/v1/anime/${anime.anime_id}/recommendations`).catch(() => null);
		if (!res?.ok) {
			recsLoaded = false;
			recsLoading = false;
			return;
		}
		const body = await res.json().catch(() => null);
		if (!body) {
			recsLoaded = false;
			recsLoading = false;
			return;
		}
		recsLoading = false;
		recommendations = body.recommendations ?? [];
		recsMemo.set(anime.anime_id, recommendations);
	}

	// Cast rows carry the actor for the chosen language. A source that names characters
	// without actors (Kitsu answers when AniList refuses this deployment) still has a cast,
	// so a language with no matches falls back to every character rather than an empty tab.
	const castRows = $derived.by(() => {
		const matching = characters.filter((c: any) =>
			(c.voice_actors ?? []).some((v: any) => v.language === language)
		);
		return matching.length ? matching : characters;
	});

	function selectTab(index: number) {
		tab = index;
		if (index === 1) loadCast();
		if (index === 3) loadRecs();
	}

	function moveIndicator() {
		if (!tabsEl || !indicator) return;
		const slot = tabs.findIndex((t) => t.id === tab);
		const button = tabsEl.querySelectorAll<HTMLButtonElement>('button[role="tab"]')[slot];
		if (!button) return;
		indicator.style.width = `${button.offsetWidth}px`;
		indicator.style.transform = `translateX(${button.offsetLeft}px)`;
		indicator.classList.add('is-ready');
	}

	$effect(() => {
		tab;
		requestAnimationFrame(moveIndicator);
	});

	// The frame animates to whichever panel is mounted.
	$effect(() => {
		tab;
		if (!panelFrame || !panelHost) return;
		const frame = panelFrame;
		const measure = () => {
			frame.style.height = `${panelHost?.scrollHeight ?? 0}px`;
		};
		requestAnimationFrame(measure);
		const observer = new ResizeObserver(measure);
		if (panelHost) observer.observe(panelHost);
		return () => observer.disconnect();
	});

	const listFolders = [
		{
			status: 'Watching',
			label: 'Watching',
			path: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'
		},
		{
			status: 'Rewatching',
			label: 'Rewatching',
			path: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5'
		},
		{
			status: 'Planning',
			label: 'Plan to Watch',
			path: 'M12 8v4l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z'
		},
		{ status: 'Completed', label: 'Completed', path: 'M20 6 9 17l-5-5' },
		{ status: 'Paused', label: 'Paused', path: 'M9 5v14M15 5v14' },
		{ status: 'Dropped', label: 'Dropped', path: 'M18 6 6 18M6 6l12 12' }
	];

	let saving = $state(false);

	/** The reference keeps every control visible to guests; the click is what asks for an account. */
	function openListMenu() {
		if (!signedIn) {
			ui.authOpen = true;
			return;
		}
		watchlistMenu = !watchlistMenu;
	}

	function openNotifyMenu() {
		if (!signedIn) {
			ui.authOpen = true;
			return;
		}
		notifyMenu = !notifyMenu;
	}

	async function setWatchlist(status: string) {
		if (saving) return;
		watchlistMenu = false;
		saving = true;
		const previous = savedStatus;
		savedStatus = status;
		try {
			await post('/api/v1/watchlist', { anime_id: anime.anime_id, status });
			toasts.push(
				'Watchlist',
				`Added to ${listFolders.find((f) => f.status === status)?.label ?? status}`,
				'success'
			);
		} catch {
			savedStatus = previous;
			toasts.push('Watchlist', 'Failed to update watchlist', 'error');
		} finally {
			saving = false;
		}
	}

	async function removeFromList() {
		if (saving) return;
		watchlistMenu = false;
		saving = true;
		const previous = savedStatus;
		savedStatus = null;
		try {
			await del(`/api/v1/watchlist/${anime.anime_id}`);
			toasts.push('Watchlist', 'Removed from watchlist', 'success');
		} catch {
			savedStatus = previous;
			toasts.push('Watchlist', 'Failed to remove from watchlist', 'error');
		} finally {
			saving = false;
		}
	}

	let shareOpen = $state(false);

	function share() {
		shareOpen = true;
	}

	const discussions = $derived<any[]>(data.discussions?.posts ?? []);
	let discussionLimit = $state(3);

	function timeAgo(value: any): string {
		if (!value) return '';
		const then = new Date(value).getTime();
		if (Number.isNaN(then)) return '';
		const diff = Math.max(0, Date.now() - then) / 1000;
		if (diff < 3600) return `${Math.max(1, Math.round(diff / 60))}m ago`;
		if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
		if (diff < 604800) return `${Math.round(diff / 86400)}d ago`;
		return `${Math.round(diff / 604800)}w ago`;
	}
</script>

<svelte:head>
	<title>{data.seo?.title ?? `${title} — CloudHub`}</title>
	<meta name="description" content={data.seo?.description ?? description.slice(0, 180)} />
	{#if data.seo?.keywords}<meta name="keywords" content={data.seo.keywords} />{/if}
	{#if data.seo?.robots}<meta name="robots" content={data.seo.robots} />{/if}
	{#if data.seo?.canonical}
		<link rel="canonical" href={data.seo.canonical} />
		<meta property="og:url" content={data.seo.canonical} />
	{/if}
	<meta property="og:type" content="video.tv_show" />
	<meta property="og:site_name" content="CloudHub" />
	<meta property="og:title" content={data.seo?.title ?? title} />
	<meta property="og:description" content={data.seo?.description ?? description.slice(0, 180)} />
	<meta property="og:image" content={data.seo?.image ?? anime?.cover_image?.extra_large} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={data.seo?.title ?? title} />
	<meta name="twitter:description" content={data.seo?.description ?? description.slice(0, 180)} />
	<meta name="twitter:image" content={data.seo?.image ?? anime?.cover_image?.extra_large} />
</svelte:head>

{#if anime}
	<div
		class="xmas-caps relative -mt-16 flex min-h-screen w-full flex-col items-center gap-5 px-4 pt-16 md:px-12"
	>
		<div class="sb-bleed-layer animate-fade-in absolute top-0 left-0 w-full">
			<div
				class="absolute inset-0 z-10 h-[280px] w-full bg-gradient-to-t from-black from-10% to-transparent"
			></div>
			{#if anime.banner_image}
				<img
					src={anime.banner_image}
					alt="banner"
					fetchpriority="high"
					class="absolute top-0 left-0 z-0 h-[250px] w-full object-cover blur-[2px] brightness-[80%]"
				/>
			{/if}
		</div>

		<div
			class="z-30 flex w-full flex-col gap-5 duration-700 lg:max-w-screen-xl lg:px-0 xl:max-w-screen-2xl"
		>
			<div class="mt-[60px] flex w-full flex-col gap-6 md:mt-[120px] md:flex-row md:items-stretch">
				<div
					class="animate-fade-in-up flex flex-col gap-6 md:w-[250px] md:flex-shrink-0"
					style="animation-delay: 100ms;"
				>
					<div class="flex flex-shrink-0 justify-center md:block">
						<img
							src={anime.cover_image?.extra_large ?? anime.cover_image?.large}
							alt={title}
							class="h-[350px] w-[250px] rounded-lg object-cover shadow-lg"
						/>
					</div>
					<div
						class="hidden flex-1 flex-col rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-white shadow md:flex"
					>
						<div class="flex h-max flex-col gap-4 select-none">
							{#each info as [label, value]}
								<div class="flex flex-col gap-1">
									<p class="text-xs font-medium text-gray-500">{label}</p>
									<span class="text-sm text-gray-300">{value}</span>
								</div>
							{/each}
						</div>
						{#if externalLinks.length}
							<div class="mt-auto flex flex-col gap-3 border-t border-zinc-800 pt-4">
								{#each externalLinks as link}
									<a
										href={link.url}
										target="_blank"
										rel="noopener noreferrer"
										class="group flex items-center gap-2 text-sm text-gray-400 transition-colors hover:text-white"
									>
										<svg
											viewBox="0 0 24 24"
											fill="currentColor"
											class="h-3.5 w-3.5"
											aria-hidden="true"
											><path
												d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2c1.2 0 2.4 1.3 3.1 3.3-.9.3-1.9.5-3.1.5s-2.2-.2-3.1-.5C9.6 5.3 10.8 4 12 4Zm-5.6 4.5c1 .3 2.2.5 3.6.5v3H5.2a8 8 0 0 1 1.2-3.5ZM6 14h4v3.7c-1.4-.4-2.7-1.6-4-3.7Zm6 3.7V14h4c-1.3 2.1-2.6 3.3-4 3.7Zm4.8-5.7h-4V9c1.4 0 2.6-.2 3.6-.5A8 8 0 0 1 16.8 12Z"
											/></svg
										>
										<span>{link.label}</span>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="ml-auto h-3 w-3 text-gray-600 transition-colors group-hover:text-gray-300"
											aria-hidden="true"><path d="M7 7h10v10" /><path d="M7 17 17 7" /></svg
										>
									</a>
								{/each}
							</div>
						{/if}
					</div>
				</div>

				<div class="mt-4 flex min-w-0 flex-grow flex-col gap-6 md:mt-0">
					<div
						class="animate-fade-in-up relative z-10 flex flex-col gap-4"
						style="animation-delay: 200ms;"
					>
						<div class="flex flex-col gap-2">
							<h1
								data-anime-title=""
								class="text-center text-lg font-bold text-white md:text-left md:text-2xl"
							>
								{title}
							</h1>
							{#if anime.title?.romaji && anime.title.romaji !== title}
								<h2
									data-anime-title=""
									class="mx-auto w-3/4 text-center text-sm font-bold italic md:w-full md:text-left md:text-lg"
									style="color: var(--primary);"
								>
									{anime.title.romaji}
								</h2>
							{/if}
						</div>

						<div class="relative">
							<div
								class="relative overflow-hidden transition-[max-height] duration-500 ease-[cubic-bezier(0.25,1,0.5,1)]"
								style="max-height: {readMore ? '4000px' : `${DESCRIPTION_LIMIT}px`}"
							>
								<div class="pb-1">
									<p
										class="mx-2 text-center text-sm leading-6 font-light text-white md:mx-0 md:text-start md:text-base"
									>
										{description}
									</p>
								</div>
								{#if !readMore && description.length > 220}
									<div
										class="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-12 bg-gradient-to-b from-transparent to-black"
										aria-hidden="true"
									></div>
								{/if}
							</div>
							{#if !readMore && description.length > 220}
								<button
									type="button"
									class="mx-auto mt-1 w-full py-1 text-center text-sm font-bold text-gray-200"
									onclick={() => (readMore = true)}>Read More</button
								>
							{/if}
							{#if readMore}
								<button
									type="button"
									class="mt-1 w-full py-1 text-center text-xs font-semibold text-zinc-400 hover:text-white"
									onclick={() => (readMore = false)}>Show Less</button
								>
							{/if}
						</div>

						<div class="flex flex-wrap justify-center gap-2 md:justify-start">
							{#each anime.genres ?? [] as genre}
								<a
									href="/search?genre={encodeURIComponent(genre)}"
									class="genre-tag rounded-full px-2 py-1 text-sm transition">{genre}</a
								>
							{/each}
						</div>

						<div class="flex flex-wrap items-center justify-center gap-3 md:justify-start">
							{#if requestDone}
								<button
									type="button"
									disabled
									class="watch-now-btn inline-flex h-9 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium shadow transition disabled:opacity-50"
									style="background: var(--primary); color: black;"
									title="You are in line for this title."
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										class="h-4 w-4"
										aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg
									>
									Requested{requestRank ? ` · #${requestRank}` : ''}
								</button>
							{:else if flags.upcoming}
								{#if signedIn}
									<button
										type="button"
										onclick={askForTitle}
										disabled={requestBusy}
										class="watch-now-btn inline-flex h-9 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium shadow transition hover:shadow-lg disabled:opacity-50"
										style="background: var(--primary); color: black;"
										title="Ask for this title to be added when it airs."
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											class="h-4 w-4"
											aria-hidden="true"
											><circle cx="12" cy="12" r="10" /><polyline points="12,6 12,12 16,14" /></svg
										>
										{requestBusy ? 'Requesting…' : 'Upcoming · Request'}
									</button>
								{:else}
									<a
										href="/?auth=login&next={encodeURIComponent(`/anime/${anime.anime_id}`)}"
										class="watch-now-btn inline-flex h-9 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium shadow transition hover:shadow-lg"
										style="background: var(--primary); color: black;"
										title="Sign in to ask for this title."
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											class="h-4 w-4"
											aria-hidden="true"
											><circle cx="12" cy="12" r="10" /><polyline points="12,6 12,12 16,14" /></svg
										>
										Upcoming
									</a>
								{/if}
							{:else if flags.canWatch}
								<a
									href="/watch/{anime.anime_id}"
									data-xcap
									class="watch-now-btn inline-flex h-9 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium shadow transition"
									style="background: var(--primary); color: black;"
								>
									<svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4" aria-hidden="true"
										><path d="M8 5v14l11-7z" /></svg
									>
									Watch Now</a
								>
							{:else}
								<button
									type="button"
									onclick={askForTitle}
									disabled={requestBusy}
									class="watch-now-btn inline-flex h-9 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium shadow transition hover:shadow-lg disabled:opacity-50"
									style="background: var(--primary); color: black;"
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										class="h-4 w-4"
										aria-hidden="true"
										><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="16" /><line
											x1="8"
											y1="12"
											x2="16"
											y2="12"
										/></svg
									>
									Request to be Added
								</button>
							{/if}

							{#if anime.trailer?.id}
								<button
									type="button"
									onclick={() => (trailerOpen = true)}
									aria-haspopup="dialog"
									class="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-700 px-3 text-sm font-medium text-white transition hover:bg-zinc-800"
								>
									<svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
									<span>Trailer</span>
								</button>
							{/if}

							{#if trailerOpen && anime.trailer?.id}
								<div
									class="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
									role="dialog"
									aria-modal="true"
									aria-label="Trailer"
									onclick={() => (trailerOpen = false)}
								>
									<div class="relative aspect-video w-full max-w-4xl" onclick={(e) => e.stopPropagation()}>
										<iframe
											class="h-full w-full rounded-lg"
											src={`https://www.youtube-nocookie.com/embed/${anime.trailer.id}?autoplay=1&rel=0`}
											title="Trailer"
											allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
											allowfullscreen
										></iframe>
										<button
											type="button"
											onclick={() => (trailerOpen = false)}
											aria-label="Close trailer"
											class="absolute -top-10 right-0 rounded-md bg-zinc-900/90 px-3 py-1 text-sm text-white"
										>Close</button>
									</div>
								</div>
							{/if}

							<div class="inline-flex h-9 items-stretch rounded-md border border-zinc-700">
								<div class="relative inline-block">
									<button
										class="inline-flex h-full items-center gap-2 rounded-l-[calc(0.375rem-1px)] bg-transparent px-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
										onclick={openListMenu}
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											class="h-4 w-4"
											aria-hidden="true"
											><path d="M10 2v8l3-3 3 3V2" /><path
												d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"
											/></svg
										>
										<span>{savedStatus ? 'Edit List' : 'Add to List'}</span>
									</button>
									{#if watchlistMenu}
										<div
											class="absolute top-full left-0 z-50 mt-1 w-56 rounded-md border border-zinc-700 bg-zinc-900 p-1 shadow-xl"
										>
											<p class="dropdown-header">Watchlist</p>
											<div class="dropdown-divider"></div>
											<div class="dropdown-section">
												{#each listFolders as folder}
													<button
														type="button"
														class="dropdown-item {savedStatus === folder.status
															? 'dropdown-item-active'
															: ''}"
														disabled={saving}
														onclick={() => setWatchlist(folder.status)}
													>
														<svg
															viewBox="0 0 24 24"
															fill="none"
															stroke="currentColor"
															stroke-width="2"
															class="h-4 w-4 shrink-0"
															aria-hidden="true"><path d={folder.path} /></svg
														>
														<span class="flex min-w-0 flex-col items-start leading-tight">
															<span>{folder.label}</span>
														</span>
													</button>
												{/each}
											</div>
											{#if savedStatus}
												<div class="dropdown-divider"></div>
												<button
													type="button"
													class="dropdown-item dropdown-danger"
													disabled={saving}
													onclick={removeFromList}
												>
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														class="h-4 w-4 shrink-0"
														aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg
													>
													<span>Remove from List</span>
												</button>
											{/if}
										</div>
									{/if}
								</div>
								<div class="relative inline-block">
									<button
										aria-label="Notification settings for this anime"
										onclick={openNotifyMenu}
										aria-expanded={notifyMenu}
										title="Notifications for this anime"
										class="inline-flex h-full items-center gap-2 rounded-r-[calc(0.375rem-1px)] border-l border-zinc-700 bg-transparent px-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											class="h-4 w-4"
											aria-hidden="true"
											><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path
												d="M13.7 21a2 2 0 0 1-3.4 0"
											/></svg
										>
									</button>
									{#if notifyMenu}
										<div
											class="absolute top-full right-0 z-50 mt-1 w-52 overflow-hidden rounded-md border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
										>
											<p class="px-3 py-1.5 text-xs text-zinc-500">Notify me about</p>
											{#each [{ mode: 'off', label: 'Nothing' }, { mode: 'new', label: 'New episodes' }, { mode: 'all', label: 'Every episode' }] as opt}
												<button
													type="button"
													class="block w-full px-3 py-1.5 text-left text-sm text-zinc-200 hover:bg-zinc-800 {notifyMode ===
													opt.mode
														? 'text-white font-medium'
														: ''}"
													onclick={() => setNotify(opt.mode as 'off' | 'new' | 'all')}
												>
													{opt.label}{notifyMode === opt.mode ? ' ✓' : ''}
												</button>
											{/each}
										</div>
									{/if}
								</div>
							</div>

							<button
								class="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-700 bg-transparent px-3 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
								onclick={share}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="h-4 w-4"
									aria-hidden="true"
									><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><path
										d="M16 6l-4-4-4 4"
									/><path d="M12 2v13" /></svg
								>
								Share</button
							>
						</div>

						<div class="flex flex-wrap justify-center gap-2 md:justify-start">
							{#each metaPills as pill}
								<div
									class="rounded-md border border-zinc-700 bg-zinc-800/30 px-2 py-1 text-xs font-medium text-white"
								>
									{pill}
								</div>
							{/each}
						</div>
					</div>

					<div
						class="animate-fade-in-up w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-white shadow md:hidden"
						style="animation-delay: 300ms;"
					>
						<div
							role="region"
							aria-label="Anime information"
							class="flex touch-pan-y gap-x-6 overflow-x-auto pb-2 select-none md:pb-0"
							use:dragScroll
						>
							{#each info as [label, value]}
								<div class="flex flex-col gap-1">
									<p class="text-xs font-medium text-gray-500">{label}</p>
									<span class="text-sm whitespace-nowrap text-gray-300">{value}</span>
								</div>
							{/each}
							{#if externalLinks.length}
								<div class="flex flex-col items-center gap-1">
									<p class="text-xs font-medium text-gray-500">External Links</p>
									<div class="flex items-center gap-4">
										{#each externalLinks as link}
											<a
												href={link.url}
												target="_blank"
												rel="noopener noreferrer"
												class="flex items-center gap-1.5 text-sm whitespace-nowrap text-gray-300 transition-colors hover:text-white"
												>{link.label}</a
											>
										{/each}
									</div>
								</div>
							{/if}
						</div>
					</div>

					<div
						class="animate-fade-in-up w-full rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 shadow"
					>
						<div
							bind:this={tabsEl}
							class="detail-tabs relative -mx-4 -mt-4 mb-6 flex overflow-clip rounded-t-[calc(0.75rem-1px)] border-b border-zinc-800/80"
							role="tablist"
							aria-label="Anime details"
						>
							{#each tabs as item (item.id)}
								<button
									type="button"
									role="tab"
									aria-selected={tab === item.id}
									class="min-w-0 flex-1 truncate px-1 py-2.5 text-center text-[11px] font-semibold tracking-wide transition-colors duration-200 hover:bg-zinc-800/30 sm:py-3 sm:text-sm sm:tracking-normal {tab ===
									item.id
										? 'text-primary'
										: 'text-zinc-400 hover:text-zinc-200'}"
									onclick={() => selectTab(item.id)}>{item.label}</button
								>
							{/each}
							<div
								bind:this={indicator}
								class="detail-tab-indicator pointer-events-none absolute bottom-0 h-[2px] bg-primary"
							></div>
						</div>

						<div bind:this={panelFrame} class="detail-panel-frame transition-[height] duration-300">
							<div bind:this={panelHost}>
								{#if tab === 0}
									<div class="detail-panel">
										{#if (anime.synonyms ?? []).length}
											<div class="mb-6">
												<h2 class="mb-2 text-lg font-semibold text-white">Alternative Titles</h2>
												<div class="flex flex-wrap gap-2">
													{#each anime.synonyms as synonym}
														<span class="rounded bg-zinc-800/50 px-2 py-1 text-sm text-gray-400"
															>{synonym}</span
														>
													{/each}
												</div>
											</div>
										{/if}

										{#if (anime.studios ?? []).length}
											<div class="mb-6">
												<h2 class="mb-2 text-lg font-semibold text-white">Studios</h2>
												<div class="flex flex-wrap gap-2">
													{#each anime.studios as studio}
														<a
															href="/search?studio={encodeURIComponent(studio.name)}"
															class="rounded bg-zinc-800/50 px-3 py-1.5 text-sm text-gray-300 transition-colors hover:bg-zinc-700/50 hover:text-white"
															>{studio.name}</a
														>
													{/each}
												</div>
											</div>
										{/if}

										{#if tags.length}
											<div class="mb-6">
												<div class="mb-2 flex items-center justify-between gap-3">
													<h2 class="text-lg font-semibold text-white">Tags</h2>
													{#if spoilerTags.length}
														<button
															type="button"
															class="text-xs font-semibold text-zinc-500 transition-colors hover:text-zinc-300"
															onclick={() => (showSpoilers = !showSpoilers)}
															>{showSpoilers ? 'Hide' : 'Show'}
															{spoilerTags.length} spoiler tags</button
														>
													{/if}
												</div>
												<div class="flex flex-wrap gap-2">
													{#each showSpoilers ? [...tags, ...spoilerTags] : tags as tag}
														<a
															href="/search?tag={encodeURIComponent(tag.name)}"
															title={tag.description}
															class="flex items-center gap-1.5 rounded px-3 py-1.5 text-sm transition-colors bg-zinc-800/50 text-gray-300 hover:bg-zinc-700/50 hover:text-white"
															>{tag.name}
															<span class="text-[10px] font-semibold text-zinc-500 tabular-nums"
																>{tag.rank}%</span
															></a
														>
													{/each}
												</div>
											</div>
										{/if}

										<div class="mb-6">
											<h2 class="mb-4 text-lg font-semibold text-white">Stats</h2>
											<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
												{#each [['Episodes', anime.episodes_total ?? 'N/A'], ['Duration', `${anime.duration ?? 0}m`], ['Subbed', anime.subbed ?? 0], ['Dubbed', anime.dubbed ?? 0]] as [label, value]}
													<div class="flex flex-col items-center rounded-lg bg-zinc-800/50 p-3">
														<span class="text-xs text-gray-400">{label}</span>
														<span class="text-xl font-bold text-white">{value}</span>
													</div>
												{/each}
											</div>
										</div>

										{#if discussions}
											<div class="mb-6">
												<div class="mb-2 flex items-center justify-between gap-3">
													<h2 class="text-lg font-semibold text-white">Discussions</h2>
													<a
														href="/community?discuss={anime.anime_id}"
														class="flex items-center gap-1.5 text-xs font-semibold text-primary/90 transition-colors hover:text-primary"
													>
														<svg
															viewBox="0 0 24 24"
															fill="none"
															stroke="currentColor"
															stroke-width="2"
															class="h-3.5 w-3.5"
															aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg
														>
														Start a discussion</a
													>
												</div>
												<div class="disc-deck grid gap-3 md:grid-cols-2 xl:grid-cols-3">
													{#each discussions.slice(0, discussionLimit) as post}
														<div class="min-w-0">
															<a
																href="/community/{post.slug}"
																class="flex h-full min-w-0 flex-col rounded-lg bg-zinc-800/40 p-4 transition-colors hover:bg-zinc-800/70"
															>
																<span class="flex items-start justify-between gap-4">
																	<span
																		class="line-clamp-3 min-w-0 flex-1 text-sm leading-normal text-zinc-200"
																		>{post.title}</span
																	>
																	<span
																		class="flex shrink-0 items-center gap-3 pt-0.5 text-xs text-zinc-500 tabular-nums"
																	>
																		<span class="flex items-center gap-1">
																			<svg
																				viewBox="0 0 24 24"
																				fill="none"
																				stroke="currentColor"
																				stroke-width="2"
																				class="h-3 w-3"
																				aria-hidden="true"
																				><path
																					d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
																				/></svg
																			>{post.likes ?? 0}</span
																		>
																		<span class="flex items-center gap-1">
																			<svg
																				viewBox="0 0 24 24"
																				fill="none"
																				stroke="currentColor"
																				stroke-width="2"
																				class="h-3 w-3"
																				aria-hidden="true"
																				><path
																					d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
																				/></svg
																			>{post.replies ?? 0}</span
																		>
																	</span>
																</span>
																<span
																	class="mt-3.5 flex min-w-0 items-center gap-2.5 text-sm text-zinc-500"
																>
																	<span class="size-6 shrink-0 rounded-full bg-zinc-800">
																		<Avatar
																			src={post.author_avatar}
																			name={post.author}
																			frame={post.author_frame}
																			size={24}
																		/>
																	</span>
																	<span class="min-w-0 max-w-[12rem] truncate text-zinc-200">
																		<RankedName
																			name={post.author_display_name ?? post.author}
																			level={post.author_level ?? 1}
																			color={post.author_rn_color || rankColor(post.author_level)}
																			cls={post.author_rn_class ?? ''}
																			delay={post.author_rn_delay ?? '0s'}
																		/>
																	</span>
																	<RankTag level={post.author_level ?? 1} size="xs" />
																	<span class="shrink-0"
																		><span class="hidden sm:inline">posted</span>{timeAgo(
																			post.created_at
																		)}</span
																	>
																	{#if (post.tags ?? []).length}
																		<span class="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
																			{#each post.tags as tag}
																				<span class="disc-tag bg-zinc-700/70 text-zinc-200"
																					>{tag}</span
																				>
																				{#if !discussions.length}
																					<p
																						class="rounded-lg bg-zinc-800/40 p-4 text-sm text-zinc-400"
																					>
																						Nobody has posted about this anime yet.
																					</p>
																				{/if}
																			{/each}
																		</span>
																	{/if}
																</span>
															</a>
														</div>
													{/each}
												</div>
												{#if discussions.length > discussionLimit}
													<button
														class="mt-2 text-xs font-semibold text-zinc-500 transition-colors hover:text-zinc-300"
														onclick={() => (discussionLimit += 3)}>Show more</button
													>
												{/if}
											</div>
										{/if}

										{#if relations.length}
											<div class="mt-6 border-t border-zinc-800/80 pt-6">
												<div class="mb-4 flex items-center justify-between">
													<div class="flex items-center">
														<svg
															viewBox="0 0 24 24"
															fill="none"
															stroke="currentColor"
															stroke-width="2"
															class="mr-2 h-4 w-4 text-primary"
															aria-hidden="true"
															><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path
																d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"
															/></svg
														>
														<h3 class="text-sm font-semibold tracking-wider text-white uppercase">
															Related Seasons &amp; Series
														</h3>
													</div>
													<span class="text-xs font-semibold text-zinc-500"
														>{relations.length} ENTRIES</span
													>
												</div>
												<div
													class="season-deck grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3"
												>
													{#each showAllRelations ? relations : relationCards as rel, index}
														<div class="season-deal" style="--i: {index}">
															<a
																href="/anime/{rel.anime_id}"
																class="group relative flex h-[80px] w-full items-center justify-center overflow-hidden rounded-[10px] transition duration-300 hover:scale-[1.02] focus:z-10 focus:scale-[1.02] focus:ring-2 focus:ring-primary focus:outline-none {rel.anime_id ===
																anime.anime_id
																	? 'active-season-card pointer-events-none cursor-default border-2'
																	: 'cursor-pointer border border-zinc-800/80'}"
																style={rel.anime_id === anime.anime_id
																	? 'border-color: var(--primary); box-shadow: 0 0 20px color-mix(in oklch, var(--primary) 20%, transparent);'
																	: ''}
															>
																<div class="absolute inset-0 z-0">
																	<img
																		src={rel.cover_image?.extra_large ?? rel.cover_image?.large}
																		alt={titleOf(rel, ui.romajiTitles)}
																		class="h-full w-full object-cover blur-[2px] brightness-[0.45] transition duration-300 group-hover:brightness-[0.55]"
																		loading="eager"
																	/>
																</div>
																<div
																	class="pointer-events-none absolute inset-0 z-10 opacity-40 transition-opacity duration-300 group-hover:opacity-50"
																	style="background-image: radial-gradient(circle, #ffffff33 1.2px, transparent 1.2px); background-size: 6px 6px;"
																></div>
																<div
																	class="relative z-20 w-full max-w-full overflow-hidden px-3 text-center transition-opacity duration-300 opacity-100"
																>
																	<span
																		class="block truncate text-[9px] font-bold tracking-widest text-primary drop-shadow-lg"
																		style="text-shadow: 0 1px 3px rgba(0,0,0,0.9);"
																		>{relationLabel(rel)}</span
																	>
																	<h4
																		data-anime-title=""
																		class="mt-0.5 line-clamp-1 text-xs font-semibold tracking-wide text-zinc-100 drop-shadow-lg transition-colors duration-300 group-hover:text-white"
																		style="text-shadow: 0 1px 3px rgba(0,0,0,0.8);"
																	>
																		{titleOf(rel, ui.romajiTitles)}
																	</h4>
																	<div
																		class="mt-0.5 flex items-center justify-center gap-1.5 text-[9px] font-medium text-zinc-400"
																		style="text-shadow: 0 1px 2px rgba(0,0,0,0.9);"
																	>
																		{#if rel.format}<span>{rel.format}</span>{/if}
																		{#if rel.format && rel.season_year}<span>•</span>{/if}
																		{#if rel.season_year}<span>{rel.season_year}</span>{/if}
																	</div>
																</div>
															</a>
														</div>
													{/each}
												</div>
												{#if relations.length > 12}
													<button
														class="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/30 py-2 text-xs font-semibold tracking-wide text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
														onclick={() => (showAllRelations = !showAllRelations)}
													>
														{showAllRelations
															? 'Show less'
															: `View all ${relations.length} related`}
													</button>
												{/if}
											</div>
										{/if}
									</div>
								{:else if tab === 1}
									<div class="detail-panel">
										<div
											class="relative z-20 mb-4 flex flex-wrap items-center justify-between gap-3"
										>
											<h3
												class="flex items-center gap-2 text-sm font-semibold tracking-wider text-white uppercase"
											>
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													class="h-4 w-4"
													aria-hidden="true"
													><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle
														cx="9"
														cy="7"
														r="4"
													/><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path
														d="M16 3.13a4 4 0 0 1 0 7.75"
													/></svg
												>
												Characters &amp; Voice Actors
											</h3>
											{#if languages.length}
												<div class="relative inline-block">
													<button
														type="button"
														class="flex h-8 items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-700 focus:border-primary focus:outline-none"
														aria-haspopup="listbox"
														aria-expanded={languageMenu}
														onclick={() => (languageMenu = !languageMenu)}
													>
														<span>{language}</span>
														<svg
															viewBox="0 0 24 24"
															fill="none"
															stroke="currentColor"
															stroke-width="2"
															class="h-3 w-3 text-zinc-500"
															aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
														>
													</button>
													{#if languageMenu}
														<div
															role="listbox"
															{@attach menuGlass({ radius: 6 })}
															class="lg-frost absolute top-full right-0 z-50 mt-1 max-h-64 w-40 overflow-y-auto rounded-md border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
														>
															{#each languages as option}
																<button
																	role="option"
																	aria-selected={language === option}
																	class="block w-full px-3 py-1.5 text-left text-xs {language ===
																	option
																		? 'text-primary'
																		: 'text-zinc-300 hover:bg-zinc-800'}"
																	onclick={() => {
																		language = option;
																		languageMenu = false;
																		castLimit = 18;
																	}}>{option}</button
																>
															{/each}
														</div>
													{/if}
												</div>
											{/if}
										</div>
										<div class="season-deck grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
											{#each castRows.slice(0, castLimit) as character, index}
												{@const actor = (character.voice_actors ?? []).find(
													(v: any) => v.language === language
												)}
												<div class="season-deal" style="--i: {index};">
													<div
														class="cast-row flex h-[76px] items-stretch overflow-hidden rounded-lg border border-zinc-800/80 bg-zinc-800/30 transition-colors hover:bg-zinc-800/60"
													>
														<div class="w-[52px] shrink-0 bg-zinc-800/60">
															<img
																loading="eager"
																referrerpolicy="no-referrer"
																class="h-full w-full object-cover"
																src={character.image}
																alt={character.name}
															/>
														</div>
														<div class="flex min-w-0 flex-1 flex-col justify-center px-3">
															<p
																class="line-clamp-2 text-[13px] leading-tight font-semibold text-zinc-100"
																title="{character.name} ({character.native_name})"
															>
																{character.name}
															</p>
															<p
																class="mt-1 text-[9px] font-bold tracking-widest uppercase text-primary"
															>
																{character.role.charAt(0) + character.role.slice(1).toLowerCase()}
															</p>
														</div>
														{#if actor}
															<div
																class="flex min-w-0 flex-1 flex-col items-end justify-center px-3 text-right"
															>
																<p
																	class="line-clamp-2 text-[13px] leading-tight font-medium text-zinc-200"
																	title="{actor.name} ({actor.native_name})"
																>
																	{actor.name}
																</p>
																<p class="mt-1 text-[10px] text-zinc-500">{actor.language}</p>
															</div>
															<div class="w-[52px] shrink-0 bg-zinc-800/60">
																<img
																	loading="eager"
																	referrerpolicy="no-referrer"
																	class="h-full w-full object-cover"
																	src={actor.image}
																	alt={actor.name}
																/>
															</div>
														{/if}
													</div>
												</div>
											{/each}
										</div>
										{#if castRows.length > castLimit}
											<div class="mt-4 flex justify-center">
												<button
													class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/30 py-2 text-xs font-semibold tracking-wide text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
													onclick={() => (castLimit += 18)}
												>
													View more ({Math.min(castLimit, castRows.length)} of {castRows.length})
												</button>
											</div>
										{/if}
										{#if castLoading || !castLoaded}
										<div class="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6" aria-hidden="true">
											<div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div>
										</div>
									{:else if !characters.length}
										<p class="py-6 text-center text-sm text-zinc-500">
											No cast listed for this title yet.
										</p>
									{/if}
									</div>
								{:else if tab === 2}
									<div class="detail-panel">
										<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
											<h3 class="text-sm font-semibold tracking-wider text-white uppercase">
												Related Seasons &amp; Series
											</h3>
											<span class="text-xs font-semibold text-zinc-500"
												>{relations.length}
												ENTRIES</span
											>
										</div>
										{#if segments.length > 2}
											<div
												bind:this={segmentBar}
												class="season-segments no-scrollbar relative mb-4 flex w-full touch-pan-y overflow-x-auto rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-1 select-none sm:inline-flex sm:w-auto sm:max-w-full"
												use:dragScroll
												role="tablist"
												aria-label="Filter related by type"
											>
												<div
													bind:this={segmentThumb}
													class="season-segment-thumb pointer-events-none absolute top-1 bottom-1 rounded-md bg-primary"
												></div>
												{#each segments as seg}
													<button
														type="button"
														role="tab"
														aria-selected={relatedSegment === seg.id}
														class="relative z-10 flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors duration-200 {relatedSegment ===
														seg.id
															? 'text-zinc-950'
															: 'text-zinc-400 hover:text-zinc-100'}"
														onclick={() => {
															relatedSegment = seg.id;
															relatedLimit = 24;
														}}
													>
														{seg.label}
														<span
															class="rounded px-1 py-px text-[10px] leading-none font-bold tabular-nums transition-colors duration-200 {relatedSegment ===
															seg.id
																? 'bg-zinc-950/20 text-zinc-950'
																: 'bg-zinc-800/80 text-zinc-500'}">{relatedCounts[seg.id]}</span
														>
													</button>
												{/each}
											</div>
										{/if}
										<div
											class="season-deck grid scroll-mt-24 grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3"
										>
											{#each relatedFiltered.slice(0, relatedLimit) as rel, index}
												<div class="season-deal" style="--i: {index}">
													<a
														href="/anime/{rel.anime_id}"
														class="group relative flex h-[80px] w-full items-center justify-center overflow-hidden rounded-[10px] transition duration-300 hover:scale-[1.02] focus:z-10 focus:scale-[1.02] focus:ring-2 focus:ring-primary focus:outline-none {rel.anime_id ===
														anime.anime_id
															? 'active-season-card pointer-events-none cursor-default border-2'
															: 'cursor-pointer border border-zinc-800/80'}"
														style={rel.anime_id === anime.anime_id
															? 'border-color: var(--primary); box-shadow: 0 0 20px color-mix(in oklch, var(--primary) 20%, transparent);'
															: ''}
													>
														<div class="absolute inset-0 z-0">
															<img
																src={rel.cover_image?.extra_large ?? rel.cover_image?.large}
																alt={titleOf(rel, ui.romajiTitles)}
																class="h-full w-full object-cover blur-[2px] brightness-[0.45] transition duration-300 group-hover:brightness-[0.55]"
																loading="eager"
															/>
														</div>
														<div
															class="pointer-events-none absolute inset-0 z-10 opacity-40 transition-opacity duration-300 group-hover:opacity-50"
															style="background-image: radial-gradient(circle, #ffffff33 1.2px, transparent 1.2px); background-size: 6px 6px;"
														></div>
														<div
															class="relative z-20 w-full max-w-full overflow-hidden px-3 text-center transition-opacity duration-300 opacity-100"
														>
															<span
																class="block truncate text-[9px] font-bold tracking-widest text-primary drop-shadow-lg"
																style="text-shadow: 0 1px 3px rgba(0,0,0,0.9);"
																>{relationLabel(rel)}</span
															>
															<h4
																data-anime-title=""
																class="mt-0.5 line-clamp-1 text-xs font-semibold tracking-wide text-zinc-100 drop-shadow-lg transition-colors duration-300 group-hover:text-white"
																style="text-shadow: 0 1px 3px rgba(0,0,0,0.8);"
															>
																{titleOf(rel, ui.romajiTitles)}
															</h4>
															<div
																class="mt-0.5 flex items-center justify-center gap-1.5 text-[9px] font-medium text-zinc-400"
																style="text-shadow: 0 1px 2px rgba(0,0,0,0.9);"
															>
																{#if rel.format}<span>{rel.format}</span>{/if}
																{#if rel.format && rel.season_year}<span>•</span>{/if}
																{#if rel.season_year}<span>{rel.season_year}</span>{/if}
															</div>
														</div>
													</a>
												</div>
											{/each}
										</div>
										{#if relatedFiltered.length > relatedLimit}
											<div class="mt-4 flex justify-center">
												<button
													class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/30 py-2 text-xs font-semibold tracking-wide text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
													onclick={() => (relatedLimit = relatedFiltered.length)}
												>
													View all {relatedFiltered.length} related
												</button>
											</div>
										{/if}
									</div>
								{:else}
									<div class="detail-panel">
										<div
											class="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]"
										>
											{#each recommendations as rec}
												<div class="mb-6">
													<AnimeCard anime={asCard(rec)} />
												</div>
											{/each}
										</div>
										{#if recsLoading || !recsLoaded}
										<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
											<div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div><div><div class="skel aspect-[2/3] w-full"></div><div class="skel mt-2 h-3 w-3/4"></div></div>
										</div>
									{:else if !recommendations.length}
										<p class="py-6 text-center text-sm text-zinc-500">
											No recommendations for this title yet.
										</p>
									{/if}
									</div>
								{/if}
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
{/if}

<ShareDialog
	open={shareOpen}
	{title}
	url={typeof location !== 'undefined' ? location.href : ''}
	onclose={() => (shareOpen = false)}
/>
