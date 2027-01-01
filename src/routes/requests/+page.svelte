<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import '$lib/vendor/Requests.91qbdj.css';

	interface QueueRow {
		anime_id: string;
		slug: string;
		title: string;
		title_romaji: string;
		cover: string;
		anilist_id: number;
		mal_id: number;
		pending: number;
		rank: number;
		first_requested_at: string;
		last_requested_at: string;
	}

	const data = page.data as any;
	const initial: QueueRow[] = data.requests?.requests ?? [];
	const totals = {
		pending: data.requests?.pending_total ?? 0,
		titles: data.requests?.anime_count ?? 0
	};

	const tabs = [
		{ id: 'most', label: 'Most Requested' },
		{ id: 'recent', label: 'Recently Requested' },
		{ id: 'waiting', label: 'Longest Waiting' },
		{ id: 'az', label: 'A–Z' }
	] as const;

	let sort = $state<(typeof tabs)[number]['id']>('most');
	let q = $state('');
	let rows = $state<QueueRow[]>(initial);
	let pageNo = $state(Number(data.requests?.page ?? 1));
	let hasMore = $state(Boolean(data.requests?.has_more));
	let loadingMore = $state(false);
	let hero = $state(initial[0]?.cover ?? '');
	let busy = $state<Record<string, boolean>>({});
	let done = $state<Record<string, boolean>>({});

	const num = (n: number) => n.toLocaleString('en-US');

	function ago(iso: string) {
		const s = Math.max(1, (Date.now() - Date.parse(iso)) / 1000);
		const units: [number, string][] = [
			[31536000, 'year'],
			[2592000, 'month'],
			[604800, 'week'],
			[86400, 'day'],
			[3600, 'hour'],
			[60, 'minute']
		];
		for (const [secs, name] of units) {
			if (s >= secs) {
				const n = Math.floor(s / secs);
				return `${n} ${name}${n === 1 ? '' : 's'} ago`;
			}
		}
		return 'just now';
	}

	const sortKey = $derived(
		sort === 'most' ? 'count' : sort === 'recent' ? 'newest' : sort === 'waiting' ? 'oldest' : 'az'
	);

	async function load(next: number, append: boolean) {
		const res = await fetch(
			`/api/v1/requests/browse?page=${next}&sort=${sortKey}&q=${encodeURIComponent(q)}`
		);
		const json = await res.json();
		const incoming: QueueRow[] = json.requests ?? [];
		rows = append ? [...rows, ...incoming] : incoming;
		pageNo = json.page ?? next;
		hasMore = Boolean(json.has_more);
		hero = rows[0]?.cover ?? '';
	}

	async function reload() {
		await load(1, false);
	}

	async function loadMore() {
		if (loadingMore || !hasMore) return;
		loadingMore = true;
		try {
			await load(pageNo + 1, true);
		} finally {
			loadingMore = false;
		}
	}

	async function request(row: QueueRow) {
		if (!session.user) {
			toasts.push('Sign in', 'Sign in to request an anime.', 'error');
			return;
		}
		busy = { ...busy, [row.anime_id]: true };
		try {
			await post(`/api/v1/requests/${row.slug ?? row.anime_id}`, {});
			done = { ...done, [row.anime_id]: true };
		} catch {
			toasts.push('Request', 'Could not submit that.', 'error');
		} finally {
			busy = { ...busy, [row.anime_id]: false };
		}
	}
</script>

<svelte:head>
	<title>Anime Requests · CloudHub</title>
	<meta
		name="description"
		content="The anime the community wants next. Search the request queue and add your voice — the most requested titles are usually added first."
	/>
</svelte:head>

<div class="relative min-h-screen bg-[#06070a] text-gray-100">
	<div class="relative -mt-16 h-52 w-full overflow-hidden bg-[#0a0b10] pt-16 sm:h-60">
		<div class="pointer-events-none absolute inset-0 z-0">
			<div
				class="hero-blur-layer absolute c-91qbdj"
				style="background-image: url('{hero}'); opacity: 0.22;"
			></div>
			<div class="hero-hatch absolute inset-0 c-91qbdj"></div>
			<div
				class="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/70 to-[#06070a]/30"
			></div>
		</div>
		<div
			class="absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl flex-col items-center justify-end px-4 pb-5 sm:px-6 md:px-8"
		>
			<h1 class="text-3xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-4xl">
				Anime Requests
			</h1>
			<p class="mt-1.5 text-xs font-medium text-gray-400 drop-shadow-sm">
				<span class="font-bold text-gray-200">{num(totals.pending)}</span> pending
				requests&nbsp;across
				<span class="font-bold text-gray-200">{num(totals.titles)}</span> titles
			</p>
		</div>
	</div>

	<div class="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 md:px-8">
		<div class="req-bar c-91qbdj">
			<div class="req-tabs c-91qbdj">
				{#each tabs as tab}
					<button
						class="req-tab {sort === tab.id ? 'is-active' : ''} c-91qbdj"
						onclick={() => {
							sort = tab.id;
							reload();
						}}>{tab.label}</button
					>
				{/each}
			</div>
			<div class="req-search c-91qbdj">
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
					class="lucide-icon lucide lucide-search req-search-ic h-3.5 w-3.5 flex-shrink-0 text-gray-500"
				>
					<path d="m21 21-4.34-4.34"></path>
					<circle cx="11" cy="11" r="8"></circle>
				</svg>
				<input
					type="text"
					placeholder="Search the queue…"
					aria-label="Search requested anime"
					class="c-91qbdj"
					bind:value={q}
					oninput={reload}
				/>
			</div>
		</div>

		<h2 class="sr-only">Requested anime</h2>
		<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
			{#each rows as row, i (row.anime_id)}
				<div class="req-cell c-91qbdj" style="animation-delay: {i * 35}ms">
					<div class="req-card c-91qbdj">
						<a class="req-top c-91qbdj" href="/anime/{row.slug}">
							<div class="req-bg c-91qbdj" style="background-image: url('{row.cover}')"></div>
							<div class="req-scrim c-91qbdj"></div>
							<span class="req-arc c-91qbdj"></span>
							<span class="req-dots c-91qbdj"></span>
							<div class="req-top-inner c-91qbdj">
								<div class="req-poster c-91qbdj">
									<img src={row.cover} alt={row.title} loading="eager" class="c-91qbdj" />
								</div>
								<div class="req-info c-91qbdj">
									<div class="req-info-head c-91qbdj">
										<span class="req-rank ((row.rank ?? i + 1) <= 3 ? 'is-top' : '') c-91qbdj"
											>#{row.rank ?? i + 1}</span
										>
										<span class="req-count c-91qbdj">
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
												class="lucide-icon lucide lucide-users h-3 w-3"
											>
												<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
												<path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
												<path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
												<circle cx="9" cy="7" r="4"></circle>
											</svg>
											{row.pending}
										</span>
									</div>
									<h3 data-anime-title="" class="req-title c-91qbdj">{row.title}</h3>
									<div class="req-meta c-91qbdj">
										<span>Last requested {ago(row.last_requested_at)}</span>
									</div>
								</div>
							</div>
						</a>
						<div class="req-strip c-91qbdj">
							<div class="req-strip-ic c-91qbdj">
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
									class="lucide-icon lucide lucide-inbox h-3.5 w-3.5"
								>
									<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline>
									<path
										d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"
									></path>
								</svg>
							</div>
							<div class="req-strip-txt c-91qbdj">
								<span class="req-strip-name c-91qbdj">{row.pending} people waiting</span>
								<span class="req-strip-sub c-91qbdj">In queue · {ago(row.first_requested_at)}</span>
							</div>
							<button
								class="req-cta {done[row.anime_id] ? 'is-req' : ''} c-91qbdj"
								title="Request this anime"
								disabled={busy[row.anime_id] || done[row.anime_id]}
								onclick={() => request(row)}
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
									class="lucide-icon lucide lucide-plus h-3.5 w-3.5"
								>
									<path d="M5 12h14"></path>
									<path d="M12 5v14"></path>
								</svg>
								{done[row.anime_id] ? 'Requested' : 'Request'}
							</button>
						</div>
					</div>
				</div>
			{/each}
		</div>
		{#if hasMore}
			<div class="mt-8 flex justify-center">
				<button class="req-more c-91qbdj" onclick={loadMore} disabled={loadingMore}
					>Load more</button
				>
			</div>
		{/if}
	</div>
</div>
