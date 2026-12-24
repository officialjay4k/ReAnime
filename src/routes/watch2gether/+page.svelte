<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import '$lib/vendor/lobby.css';

	const tabs = ['all', 'live', 'waiting', 'ended', 'friends', 'mine'] as const;
	const labels: Record<(typeof tabs)[number], string> = {
		all: 'All',
		live: 'Live',
		waiting: 'Waiting',
		ended: 'Ended',
		friends: "Friends' Rooms",
		mine: 'My Rooms'
	};
	const emptyCopy: Record<(typeof tabs)[number], { title: string; body: string }> = {
		all: {
			title: 'No parties right now',
			body: 'Be the first — start a party from any anime page.'
		},
		live: {
			title: 'No parties right now',
			body: 'Be the first — start a party from any anime page.'
		},
		waiting: {
			title: 'No parties right now',
			body: 'Be the first — start a party from any anime page.'
		},
		ended: {
			title: 'No parties right now',
			body: 'Be the first — start a party from any anime page.'
		},
		friends: {
			title: "Sign in to see your friends' rooms",
			body: 'Rooms hosted by friends are listed here once you are signed in.'
		},
		mine: {
			title: 'You have no rooms',
			body: 'Start one from any anime page to host your own watch party.'
		}
	};

	let feed = $state<any>(page.data.feed?.data ?? { rooms: [], total: 0, total_pages: 1 });
	let tab = $state<(typeof tabs)[number]>('all');
	let pageNo = $state(1);
	let working = $state(false);
	// The skeleton is a shape the reader has to decode; between two empty tabs it looks
	// like a search field that then vanishes, so it belongs to the first load only.
	let loadedOnce = $state(Boolean(page.data.feed));
	let name = $state('');

	const rows = $derived(feed.rooms ?? []);
	const pages = $derived(feed.total_pages ?? 1);
	const heroCover = $derived(rows[0]?.animeCover ?? '');
	const pageWindow = $derived.by(() => {
		const first = Math.min(Math.max(1, pageNo - 2), Math.max(1, pages - 4));
		return Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);
	});

	function ago(iso: string) {
		const secs = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
		const steps: [number, string][] = [
			[31536000, 'year'],
			[2592000, 'month'],
			[604800, 'week'],
			[86400, 'day'],
			[3600, 'hour'],
			[60, 'minute']
		];
		for (const [size, unit] of steps) {
			if (secs >= size) {
				const n = Math.floor(secs / size);
				return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
			}
		}
		return 'just now';
	}

	async function fetchFeed(next = 1, nextTab = tab) {
		working = true;
		try {
			const res = await fetch(`/api/v1/watch2gether/rooms?tab=${nextTab}&page=${next}`);
			const json = await res.json();
			feed = json.data ?? { rooms: [], total: 0, total_pages: 1 };
			pageNo = next;
			tab = nextTab;
		} finally {
			working = false;
			loadedOnce = true;
		}
	}

	async function createRoom() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to host a room.', 'error');
		try {
			const res = await post<{ room: any }>('/api/v1/watch2gether/create', {
				name: name || `${session.user.username}'s room`
			});
			location.href = `/watch2gether/${res.room?.slug ?? res.room?.id}`;
		} catch {
			toasts.push('Room', 'Could not create that room.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Watch Parties · CloudHub</title>
	<meta
		name="description"
		content="Join or host a synced watch party with other CloudHub members."
	/>
</svelte:head>

<div class="relative sb-bleed-bg min-h-screen bg-[#06070a] text-gray-100">
	<div
		class="relative sb-bleed sb-bleed-bg -mt-16 h-52 w-full overflow-hidden bg-[#0a0b10] pt-16 sm:h-60"
	>
		<div class="sb-bleed-layer pointer-events-none absolute inset-0 z-0">
			{#if heroCover}
				<div
					class="hero-blur-layer absolute"
					style={`background-image: url('${heroCover}');`}
				></div>
			{/if}
			<div class="hero-hatch absolute inset-0"></div>
			<div
				class="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/70 to-[#06070a]/30"
			></div>
		</div>
		<div
			class="absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl items-end justify-center px-4 pb-6 sm:px-6 md:px-8"
		>
			<h1
				class="flex items-center gap-2.5 text-3xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-4xl"
			>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="h-7 w-7 text-primary sm:h-8 sm:w-8"
				>
					<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
					<path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
					<path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
					<circle cx="9" cy="7" r="4"></circle>
				</svg>
				Watch2Gether
			</h1>
		</div>
	</div>

	<div class="mx-auto max-w-7xl px-4 pt-6 pb-12">
		<div class="lobby-tabs" role="tablist" aria-label="Room filters">
			{#each tabs as t}
				<button
					class="lobby-tab"
					class:is-active={tab === t}
					role="tab"
					aria-selected={tab === t}
					tabindex={tab === t ? 0 : -1}
					onclick={() => fetchFeed(1, t)}
				>
					{labels[t]}
				</button>
			{/each}
		</div>

		<h2 class="sr-only">Open rooms</h2>

		{#if rows.length === 0 && working && !loadedOnce}
			<div class="px-4 py-24" aria-busy="true" aria-live="polite">
				<div class="mx-auto h-6 w-40 animate-pulse rounded bg-white/10"></div>
				<div class="mx-auto mt-3 h-4 w-64 animate-pulse rounded bg-white/[0.06]"></div>
			</div>
		{:else if rows.length === 0}
			<div class="px-4 py-24 text-center">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="mx-auto h-10 w-10 text-zinc-600"
				>
					<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
					<circle cx="9" cy="7" r="4"></circle>
					<path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
					<path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
				</svg>
				<h3 class="mt-4 text-base font-semibold text-white">
					{tab === 'friends' && session.user
						? "Friends' rooms are on the way"
						: emptyCopy[tab].title}
				</h3>
				<p class="mx-auto mt-2 max-w-md text-sm text-zinc-500">{emptyCopy[tab].body}</p>
			</div>
		{:else}
			<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				{#each rows as room, i (`${room.streamId}-${i}`)}
					{@const status = (room.status ?? 'Live').toLowerCase()}
					<button
						class="lobby-card group text-left"
						class:is-live={status === 'live'}
						class:is-waiting={status === 'waiting'}
						class:is-ended={status === 'ended'}
						onclick={() => (location.href = `/watch2gether/${room.streamId}`)}
					>
						<div class="lobby-top">
							{#if room.animeBanner}
								<div class="lobby-bg" style={`background-image: url('${room.animeBanner}')`}></div>
							{/if}
							<div class="lobby-scrim"></div>
							<span class="lobby-arc"></span>
							<span class="lobby-dots"></span>
							<div class="lobby-top-inner">
								<div class="lobby-poster">
									{#if room.animeCover}
										<img src={room.animeCover} alt={room.title} loading="eager" />
									{/if}
								</div>
								<div class="lobby-info">
									<div class="lobby-info-head">
										<span class="lobby-status {status}">
											{#if status === 'live'}<span class="lobby-live-dot"></span>{/if}
											{status.toUpperCase()}
										</span>
										<span class="lobby-viewers">
											<svg
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												class="h-3 w-3"
											>
												<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path>
												<circle cx="12" cy="12" r="3"></circle>
											</svg>
											{room.viewers ?? 0}
										</span>
									</div>
									<h3 class="lobby-title">{room.title}</h3>
									<div class="lobby-meta">
										<span>EP {room.currentEpisode}</span>
										<span class="lobby-dot">·</span>
										<span>{room.duration ?? 24}m</span>
									</div>
									{#if room.starts}
										<div class="lobby-starts">
											<svg
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												class="h-2.5 w-2.5"
											>
												<circle cx="12" cy="12" r="10"></circle>
												<path d="M12 6v6l4 2"></path>
											</svg>
											{room.starts}
										</div>
									{/if}
								</div>
							</div>
						</div>
						<div class="lobby-host">
							<div class="lobby-host-av">
								{#if room.hostAvatar}
									<img
										src={room.hostAvatar || '/rover.jpg'}
										alt={room.hostUsername}
										loading="eager"
									/>
								{:else}
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="h-3.5 w-3.5 text-amber-300"
									>
										<path
											d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"
										></path>
										<path d="M5 21h14"></path>
									</svg>
								{/if}
							</div>
							<div class="lobby-host-txt">
								<span class="lobby-host-name">{room.hostUsername}</span>
								<span class="lobby-host-sub">Created · {ago(room.createdAt)}</span>
							</div>
							<span class="lobby-host-join">{status === 'waiting' ? 'Wait →' : 'Join →'}</span>
						</div>
					</button>
				{/each}
			</div>
		{/if}

		{#if pages > 1}
			<nav class="mt-8 flex items-center justify-center gap-1.5" aria-label="Pagination">
				<button class="lobby-page" disabled={pageNo <= 1} onclick={() => fetchFeed(pageNo - 1)}
					>Prev</button
				>
				{#each pageWindow as i}
					<button
						class="lobby-page"
						class:is-active={pageNo === i + 1}
						onclick={() => fetchFeed(i + 1)}
					>
						{i + 1}
					</button>
				{/each}
				<button class="lobby-page" disabled={pageNo >= pages} onclick={() => fetchFeed(pageNo + 1)}
					>Next</button
				>
			</nav>
		{/if}

		{#if session.user}
			<div class="mt-10 flex flex-wrap items-center justify-center gap-2">
				<input
					bind:value={name}
					placeholder="Room name"
					aria-label="Room name"
					class="w-56 rounded-full border border-white/10 bg-black/40 px-4 py-2 text-xs text-white outline-none placeholder:text-zinc-500"
				/>
				<button
					class="rounded-full bg-primary px-4 py-2 text-xs font-bold text-black transition hover:brightness-110"
					onclick={createRoom}>Host a room</button
				>
			</div>
		{/if}
	</div>
</div>
