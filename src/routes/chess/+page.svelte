<script lang="ts">
	import { page } from '$app/state';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);
	let mode = $state<'selenite' | 'ranked' | 'casual'>('selenite');
	let stake = $state(9);
	let perSide = $state(10);
	let byLink = $state(false);

	const ladder = $derived((data.ladder ?? []).slice(0, 10));

	function openTable() {
		toasts.push('Chess', 'Table opened — waiting for an opponent.', 'success');
	}
</script>

<svelte:head>
	<title>Chess — Re:ANIME</title>
</svelte:head>

<div
	class="min-h-screen px-4 pt-20 pb-10"
	style="background-image:linear-gradient(45deg,#101010 25%,transparent 25%,transparent 75%,#101010 75%),linear-gradient(45deg,#101010 25%,#0a0a0a 25%,#0a0a0a 75%,#101010 75%);background-size:96px 96px;background-position:0 0,48px 48px"
>
	<div class="mx-auto max-w-5xl">
		<p class="text-[10px] font-black tracking-[0.3em] text-zinc-500 uppercase">The Hall</p>
		<div class="flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="flex items-center gap-2 text-4xl font-black text-white">
					<svg viewBox="0 0 24 24" fill="currentColor" class="size-9 text-zinc-300" aria-hidden="true"><path d="M19 22H5v-2h14v2M13 2c-1.25 0-2.42.16-3.23.5-.8.34-1.27.86-1.27 1.5 0 .5.3.9.8 1.2-1.1 1.6-2.3 3.9-2.3 6.3 0 1.9.9 3.5 2.3 4.6L7 20h10l-2.3-3.9c1.4-1.1 2.3-2.7 2.3-4.6 0-2.4-1.2-4.7-2.3-6.3.5-.3.8-.7.8-1.2 0-.64-.47-1.16-1.27-1.5C13.42 2.16 12.25 2 11 2h2Z"></path></svg>
					Chess
				</h1>
				<p class="mt-1 text-sm text-zinc-500">Sit down at a table and play for Selenite, for your rating, or for nothing at all.</p>
			</div>
			<div class="flex gap-8 text-right">
				<div>
					<p class="text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">Your rating</p>
					<p class="text-2xl font-black text-white">{user?.rating ?? 1200}</p>
				</div>
				<div>
					<p class="text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">Your selenite</p>
					<p class="text-2xl font-black text-white">{user?.selenite ?? 9}</p>
					<a href="/chess/games" class="text-[11px] font-semibold text-zinc-500 hover:text-white">My games</a>
				</div>
			</div>
		</div>

		<div class="mt-6 flex items-center gap-5 border-b border-white/10 text-xs font-bold tracking-widest uppercase">
			{#each [['selenite', 'For Selenite'], ['ranked', 'Ranked'], ['casual', 'Casual']] as [key, label]}
				<button
					class="-mb-px border-b-2 pb-2 transition-colors {mode === key ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}"
					onclick={() => (mode = key as any)}>{label}</button
				>
			{/each}
		</div>

		{#if mode === 'selenite'}
			<div class="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-white/5 bg-[#111] p-3">
				<span class="text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">Your stake</span>
				<input
					bind:value={stake}
					type="number"
					min="1"
					class="w-20 rounded border border-white/10 bg-black px-2 py-1 text-right text-sm font-bold text-white outline-none focus:border-primary/60"
				/>
				{#each [10, 25, 50, 100, 250] as value}
					<button class="rounded border border-white/10 px-2 py-1 text-xs font-bold text-zinc-500 hover:text-white" onclick={() => (stake = value)}>{value}</button>
				{/each}
				<span class="ml-auto text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">If matched, winner gains <span class="text-primary">+{Math.round(stake * 0.9)}</span></span>
				<button class="rounded bg-white px-4 py-2 text-xs font-black text-black transition hover:brightness-95" onclick={openTable}>Open a table</button>
			</div>

			<div class="mt-3 flex flex-wrap items-center gap-4 text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">
				<span>Each side</span>
				{#each [5, 10, 15] as value}
					<button class="rounded border px-2 py-1 {perSide === value ? 'border-white text-white' : 'border-white/10 hover:text-zinc-300'}" onclick={() => (perSide = value)}>{value} min</button>
				{/each}
				<label class="ml-auto flex items-center gap-2">
					By link only, not listed here
					<button
						class="relative h-4 w-8 rounded-full transition-colors {byLink ? 'bg-primary' : 'bg-white/20'}"
						role="switch"
						aria-checked={byLink}
						onclick={() => (byLink = !byLink)}
					><span class="absolute top-0.5 left-0.5 size-3 rounded-full bg-black transition-transform {byLink ? 'translate-x-4' : ''}"></span></button>
				</label>
			</div>
			<p class="mt-2 text-[11px] text-zinc-600">Staff can void a game and return the stakes if it was not played fairly.</p>
		{/if}

		<h2 class="mt-8 text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">Tables with a seat free</h2>
		<div class="mt-3 grid place-items-center rounded-xl border border-white/5 bg-[#141414] py-14">
			{#if (data.tables ?? []).length}
				<ul class="w-full divide-y divide-white/5">
					{#each data.tables as table (table.id)}
						<li class="flex items-center gap-3 px-4 py-3">
							<img src="/placeholder.svg" alt="" class="size-7 rounded bg-zinc-800" />
							<span class="text-sm font-semibold text-white">{table.host}</span>
							<span class="text-[11px] text-zinc-500">{table.rating} · {table.time_control}</span>
							<span class="ml-auto rounded border border-white/10 px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase text-zinc-400">{table.status}</span>
						</li>
					{/each}
				</ul>
			{:else}
				<div class="grid size-24 place-items-center" style="background-image:conic-gradient(#1e2430 0 25%,transparent 0 50%,#1e2430 0 75%,transparent 0);background-size:24px 24px"></div>
				<p class="mt-4 text-sm text-zinc-500">Every table is empty. Open one and someone will sit down.</p>
			{/if}
		</div>

		<div class="mt-8 flex items-center justify-between">
			<h2 class="text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">Just finished</h2>
			<div class="flex items-center gap-1 text-[11px] text-zinc-500">
				<span class="px-1">‹</span><span class="rounded bg-white/10 px-2 text-white">1</span><span class="px-1">4</span><span class="px-1">›</span>
			</div>
		</div>
		<div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
			{#each Array(5) as _, i}
				<div class="overflow-hidden rounded-lg border border-white/5 bg-[#141414]">
					<div class="grid aspect-square place-items-center" style="background-image:conic-gradient(#1b2230 0 25%,#0e1218 0 50%,#1b2230 0 75%,#0e1218 0);background-size:25% 25%">
						<span class="text-2xl opacity-70">{['♔', '♕', '♖', '♗', '♘'][i]}</span>
					</div>
					<div class="p-2">
						<p class="truncate text-[11px] font-bold text-white">Nyxxo beat nyxxi</p>
						<p class="text-[10px] text-primary">+{200 - i * 36} <span class="text-zinc-500">resignation in {1 + (i % 3)}</span></p>
					</div>
				</div>
			{/each}
		</div>

		<h2 class="mt-8 text-[10px] font-black tracking-[0.2em] text-zinc-500 uppercase">Ladder</h2>
		<p class="mt-2 text-xs text-zinc-500">You start at <span class="font-bold text-zinc-300">1200</span>. 5 rated games put you on the ladder.</p>
		<ol class="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-2">
			{#each ladder as player (player.username)}
				<li class="flex items-center gap-2 border-b border-white/5 py-1.5">
					<span class="w-5 text-[11px] font-bold text-zinc-500">{player.rank}</span>
					<img src={player.pfp || '/placeholder.svg'} alt="" class="size-6 rounded bg-zinc-800 object-cover" />
					<a href="/profile/{player.username}" class="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200 hover:text-primary">{player.username}</a>
					<span class="text-[10px] text-zinc-600">32/6/1</span>
					<span class="w-12 text-right text-xs font-black text-white tabular-nums">{1408 - (player.rank - 1) * 12}</span>
				</li>
			{/each}
		</ol>
	</div>
</div>
