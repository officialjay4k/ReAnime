<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const first = page.data as any;
	const sorts = [
		{ id: 'votes', label: 'Most Requested' },
		{ id: 'recent', label: 'Recently Requested' },
		{ id: 'waiting', label: 'Longest Waiting' },
		{ id: 'az', label: 'A–Z' }
	] as const;

	let sort = $state<(typeof sorts)[number]['id']>('votes');
	let q = $state('');
	let rows = $state<any[]>(first.requests?.requests ?? []);
	let totals = $state({
		votes: first.requests?.total_votes ?? 0,
		series: first.requests?.total_series ?? 0
	});
	let requested = $state<Record<string, boolean>>({});
	let loading = $state(false);

	const num = (n: number) => n.toLocaleString('en-US');

	async function reload() {
		loading = true;
		try {
			const res = await fetch(`/api/v1/requests?sort=${sort}&q=${encodeURIComponent(q)}`);
			const json = await res.json();
			rows = json.requests ?? [];
			totals = { votes: json.total_votes ?? 0, series: json.total_series ?? 0 };
		} finally {
			loading = false;
		}
	}

	async function request(row: any) {
		if (!session.user) return toasts.push('Sign in', 'Sign in to request an anime.', 'error');
		try {
			await post('/api/v1/requests', { title: row.title, anilist_id: row.anilist_id });
			requested = { ...requested, [row.id]: true };
			row.votes += 1;
		} catch {
			toasts.push('Request', 'Could not submit that.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Anime Requests - Re:ANIME</title>
	<meta
		name="description"
		content="Request anime you want to see on Re:ANIME and vote on what gets added next."
	/>
</svelte:head>

<div class="min-h-screen bg-[#06070a] text-gray-100">
	<div class="mx-auto max-w-6xl px-4 pt-24 pb-16 sm:px-6">
		<header class="mb-8 text-center">
			<h1 class="text-3xl font-extrabold tracking-tight text-white">Anime Requests</h1>
			<p class="mt-1.5 text-xs text-zinc-400">
				<span class="font-semibold text-zinc-200">{num(totals.votes)}</span> pending requests across
				<span class="font-semibold text-zinc-200">{num(totals.series)}</span> titles
			</p>
		</header>

		<div class="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06]">
			<div class="flex flex-wrap items-center gap-5">
				{#each sorts as s}
					<button
						class="-mb-px border-b-2 pb-2.5 text-[13px] font-semibold transition-colors {sort === s.id
							? 'border-primary text-primary'
							: 'border-transparent text-zinc-400 hover:text-white'}"
						onclick={() => {
							sort = s.id;
							reload();
						}}>{s.label}</button
					>
				{/each}
			</div>
			<label class="mb-2 flex items-center gap-2 text-xs text-zinc-500">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
				<input
					bind:value={q}
					oninput={() => reload()}
					placeholder="Search the queue…"
					aria-label="Search the request queue"
					class="w-44 border-0 bg-transparent text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
				/>
			</label>
		</div>

		{#if rows.length === 0 && !loading}
			<p class="py-24 text-center text-sm text-zinc-500">Nothing in this view yet.</p>
		{:else}
			<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each rows as row, i (row.id)}
					{@const done = requested[row.id] || row.status === 'fulfilled'}
					<li class="overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02]">
						<a href={`/anime?anilist=${row.anilist_id}`} class="flex gap-3 p-3">
							<div class="relative shrink-0">
								<img
									src={row.cover || '/placeholder.svg'}
									alt=""
									class="h-[100px] w-[72px] rounded-lg object-cover"
									loading="lazy"
								/>
								<span
									class="absolute -top-1 -left-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-black text-black"
									>#{i + 1}</span
								>
							</div>
							<div class="min-w-0 flex-1">
								<div class="mb-1 flex items-start justify-between gap-2">
									<span class="line-clamp-2 text-[15px] leading-snug font-bold text-white"
										>{row.title}</span
									>
									<span class="flex shrink-0 items-center gap-1 text-[11px] text-zinc-400">
										<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path></svg>
										{num(row.votes)}
									</span>
								</div>
								<p class="text-[12px] text-zinc-500">Last requested {row.time}</p>
							</div>
						</a>
						<div class="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3 py-2.5">
							<div class="min-w-0">
								<p class="flex items-center gap-1.5 text-[12px] font-semibold text-zinc-200">
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5 text-zinc-500" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path></svg>
									{num(row.votes)} people waiting
								</p>
								<p class="mt-0.5 truncate text-[11px] text-zinc-500">In queue · {row.time}</p>
							</div>
							<button
								class="flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors {done
									? 'border-primary/40 bg-primary/15 text-primary'
									: 'border-white/15 text-zinc-300 hover:border-white/35 hover:text-white'}"
								onclick={() => request(row)}
								disabled={done}
							>
								{#if done}
									✓ Requested
								{:else}
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>
									Request
								{/if}
							</button>
						</div>
					</li>
				{/each}
			</ul>
		{/if}

		{#if rows.length > 0}
			<div class="mt-8 flex justify-center">
				<button
					class="rounded-full border border-white/15 px-5 py-2 text-[12px] font-semibold text-zinc-300 transition-colors hover:border-white/35 hover:text-white"
					onclick={reload}>Load more</button
				>
			</div>
		{/if}
	</div>
</div>
