<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const tabs = ['all', 'live', 'waiting', 'ended', 'friends', 'mine'] as const;
	const labels: Record<(typeof tabs)[number], string> = {
		all: 'All',
		live: 'Live',
		waiting: 'Waiting',
		ended: 'Ended',
		friends: "Friends' Rooms",
		mine: 'My Rooms'
	};

	let feed = $state<any>(page.data.feed ?? { rooms: [] });
	let tab = $state<(typeof tabs)[number]>('all');
	let pageNo = $state(1);
	let working = $state(false);
	let name = $state('');

	const rows = $derived(feed.rooms ?? []);
	const pages = $derived(feed.pages ?? 1);

	async function fetchFeed(next = 1, nextTab = tab) {
		working = true;
		try {
			const res = await fetch(`/api/v1/watch2gether/rooms?tab=${nextTab}&page=${next}`);
			feed = await res.json();
			pageNo = next;
			tab = nextTab;
		} finally {
			working = false;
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
	<title>Watch2Gether - Re:ANIME</title>
	<meta name="description" content="Join or host a synced watch party with other Re:ANIME members." />
</svelte:head>

<div class="min-h-screen bg-[#06070a] text-gray-100">
	<div class="mx-auto max-w-6xl px-4 pt-24 pb-16 sm:px-6">
		<header class="text-center">
			<h1 class="flex items-center justify-center gap-2.5 text-3xl font-extrabold tracking-tight text-white">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-7 text-primary" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
				Watch2Gether
			</h1>
		</header>

		<div class="mt-7 mb-5 flex flex-wrap items-center justify-center gap-6 border-b border-white/[0.06]">
			{#each tabs as t}
				<button
					class="-mb-px border-b-2 pb-2.5 text-[13px] font-semibold transition-colors {tab === t
						? 'border-primary text-primary'
						: 'border-transparent text-zinc-400 hover:text-white'}"
					onclick={() => fetchFeed(1, t)}
				>
					{labels[t]}
				</button>
			{/each}
		</div>

		{#if rows.length === 0 && !working}
			<p class="py-24 text-center text-sm text-zinc-500">No rooms in this view right now.</p>
		{:else}
			<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each rows as room (room.id)}
					{@const status = room.status ?? 'live'}
					<li>
						<a
							href={`/watch2gether/${room.slug ?? room.id}`}
							class="flex gap-3 overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 transition-colors hover:border-white/20"
						>
							<div class="relative shrink-0">
								<img
									src={room.anime?.cover_image?.large ?? room.anime?.cover ?? '/placeholder.svg'}
									alt=""
									class="h-[124px] w-[88px] rounded-lg object-cover"
									loading="lazy"
								/>
							</div>
							<div class="flex min-w-0 flex-1 flex-col">
								<div class="flex items-start justify-between gap-2">
									<span
										class="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black tracking-wide uppercase {status ===
										'ended'
											? 'bg-white/10 text-zinc-300'
											: status === 'waiting'
												? 'bg-amber-400/15 text-amber-300'
												: 'bg-primary/20 text-primary'}"
									>
										{#if status === 'live'}
											<span class="size-1.5 rounded-full bg-primary"></span>
										{/if}
										{status}
									</span>
									<span class="flex shrink-0 items-center gap-1 text-[11px] text-zinc-500">
										<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>
										{room.participants ?? 0}
									</span>
								</div>
								<h2 class="mt-1.5 line-clamp-2 text-[15px] leading-snug font-bold text-white">
									{room.name}
								</h2>
								<p class="mt-1 text-[12px] text-zinc-400">
									EP {room.episode_id} <span class="text-zinc-600">·</span>
									{room.duration ?? 24}m
								</p>
								<div class="mt-auto flex items-center justify-between gap-2 pt-3">
									<span class="flex min-w-0 items-center gap-1.5">
										<span class="grid size-4 shrink-0 place-items-center rounded-full bg-white/10 text-[9px] font-bold text-zinc-300"
											>{(room.host ?? '?').slice(0, 1).toUpperCase()}</span
										>
										<span class="truncate text-[11px] text-zinc-400">{room.host}</span>
									</span>
									<span class="shrink-0 text-[11px] text-zinc-500">{room.time}</span>
								</div>
							</div>
						</a>
					</li>
				{/each}
			</ul>
		{/if}

		{#if pages > 1}
			<nav class="mt-8 flex items-center justify-center gap-1.5 text-[12px]" aria-label="Pagination">
				<button
					class="rounded px-2.5 py-1.5 text-zinc-400 transition-colors hover:text-white disabled:opacity-40"
					disabled={pageNo <= 1}
					onclick={() => fetchFeed(pageNo - 1)}>Prev</button
				>
				{#each Array(pages) as _, i}
					<button
						class="size-7 rounded font-semibold transition-colors {pageNo === i + 1
							? 'bg-primary text-black'
							: 'text-zinc-400 hover:text-white'}"
						onclick={() => fetchFeed(i + 1)}>{i + 1}</button
					>
				{/each}
				<button
					class="rounded px-2.5 py-1.5 text-zinc-400 transition-colors hover:text-white disabled:opacity-40"
					disabled={pageNo >= pages}
					onclick={() => fetchFeed(pageNo + 1)}>Next</button
				>
			</nav>
		{/if}

		<div class="mt-10 flex flex-wrap items-center justify-center gap-2">
			<input
				bind:value={name}
				placeholder="Room name"
				aria-label="Room name"
				class="w-56 rounded-full border border-white/10 bg-black/40 px-4 py-2 text-xs text-white outline-none placeholder:text-zinc-500 focus:border-primary/60"
			/>
			<button
				class="rounded-full bg-primary px-4 py-2 text-xs font-bold text-black transition hover:brightness-110"
				onclick={createRoom}>Create room</button
			>
		</div>
	</div>
</div>
