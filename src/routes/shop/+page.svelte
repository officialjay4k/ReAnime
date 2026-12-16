<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);
	const owned = $derived<string[]>((user?.shopOwned ?? []) as string[]);

	let filter = $state('all');
	let query = $state('');

	const all = $derived((data.items ?? []) as any[]);

	const filters = $derived([
		{ id: 'all', label: 'All Items', count: all.length },
		{ id: 'Christmas 2026', label: 'Christmas 2026', count: all.filter((i) => i.collection === 'Christmas 2026').length },
		{ id: 'nameplate', label: 'Nameplates', count: all.filter((i) => i.slot === 'nameplate').length },
		{ id: 'effect', label: 'Profile Effects', count: all.filter((i) => i.slot === 'effect').length },
		{ id: 'boost', label: 'Boosts', count: all.filter((i) => i.slot === 'boost').length }
	]);

	const items = $derived(
		all.filter(
			(i) =>
				(filter === 'all' || i.slot === filter || i.collection === filter) &&
				(!query || i.name.toLowerCase().includes(query.toLowerCase()))
		)
	);

	const rarityTone: Record<string, string> = {
		common: 'text-zinc-400',
		rare: 'text-sky-400',
		epic: 'text-fuchsia-400',
		legendary: 'text-amber-400',
		mythic: 'text-orange-400'
	};

	const rarityChip: Record<string, string> = {
		common: 'text-zinc-300',
		rare: 'bg-sky-500/15 text-sky-300',
		epic: 'bg-fuchsia-500/15 text-fuchsia-300',
		legendary: 'bg-amber-500/15 text-amber-300',
		mythic: 'bg-orange-500 text-black'
	};

	const endsIn = (hours: number) => {
		const end = new Date();
		end.setUTCHours(end.getUTCHours() + hours);
		const diff = end.getTime() - Date.now();
		const h = Math.floor(diff / 3600000);
		const m = Math.floor((diff % 3600000) / 60000);
		const s = Math.floor((diff % 60000) / 1000);
		return `${h}h ${m}m ${s}s`;
	};

	async function buy(item: any) {
		if (!session.user) return toasts.push('Sign in', 'Sign in to buy cosmetics.', 'error');
		try {
			await post('/api/v1/user/shop/claim', { id: item.id });
			await session.refresh();
			toasts.push('Shop', `${item.name} unlocked.`, 'success');
		} catch {
			toasts.push('Shop', 'Not enough selenite.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Shop - Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-[1500px] px-4 pt-20 pb-16">
	<header class="mb-6 text-center">
		<h1 class="text-3xl font-black tracking-tight text-white sm:text-4xl">Shop</h1>
		<p class="mt-1 text-sm text-zinc-500">Spend your Selenite on exclusive avatar frames, collectibles and more</p>
	</header>

	<div class="mb-3 flex flex-wrap items-center gap-2">
		<div class="relative w-full max-w-xs">
			<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
			<input
				class="h-10 w-full rounded-lg border border-white/10 bg-black/40 pr-3 pl-9 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-primary/60"
				placeholder="Search the shop..."
				bind:value={query}
				aria-label="Search the shop"
			/>
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			{#each filters as option}
				<button
					class="rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors {filter === option.id
						? 'border-primary bg-primary text-black'
						: 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'}"
					onclick={() => (filter = option.id)}
				>
					{option.label}
					{#if option.id !== 'all'}<span class="ml-1 tabular-nums opacity-70">({option.count})</span>{/if}
					{#if option.id === 'all'}<span class="ml-1 tabular-nums opacity-70">({option.count})</span>{/if}
				</button>
			{/each}
		</div>

		<div class="ml-auto flex items-center gap-2">
			<div class="flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3">
				<span class="text-[10px] font-black tracking-widest text-zinc-500 uppercase">Balance:</span>
				<span class="text-sm">◆</span>
				<span class="text-sm font-black text-primary tabular-nums">{(user?.selenite ?? 0).toLocaleString()}</span>
				<span class="text-[11px] font-bold text-zinc-500">Selenite</span>
			</div>
			<button class="grid size-9 place-items-center rounded-lg border border-white/10 text-zinc-500 transition-colors hover:text-white" aria-label="How Selenite works">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
			</button>
		</div>
	</div>

	<div class="mb-5 flex flex-wrap items-center justify-between gap-2">
		<p class="text-[11px] font-bold text-zinc-500">{items.length} items available</p>
		<div class="flex items-center gap-2">
			<span class="flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-black tracking-wide text-primary">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
				Ends in {endsIn(16)}
			</span>
			<span class="flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-black tracking-wide text-primary">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
				Ends in {endsIn(5)}
			</span>
		</div>
	</div>

	<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
		{#each items as item (item.id)}
			{@const isOwned = owned.includes(item.id)}
			{@const affordable = (user?.selenite ?? 0) >= item.price}
			<li class="group relative overflow-hidden rounded-xl border border-white/10 bg-card">
				<div class="relative aspect-[3/4] w-full overflow-hidden bg-gradient-to-br from-zinc-900 to-black">
					<div
class="absolute inset-0 opacity-70 transition-opacity group-hover:opacity-100"
data-preview={item.preview}
style="background:
radial-gradient(120% 90% at 50% 110%, {item.rarity === 'mythic'
? 'rgba(249,115,22,0.35)'
: item.rarity === 'legendary'
? 'rgba(245,158,11,0.28)'
: item.rarity === 'epic'
? 'rgba(217,70,239,0.26)'
: item.rarity === 'rare'
? 'rgba(56,189,248,0.24)'
: 'rgba(148,163,184,0.16)'} 0%, transparent 70%)"
></div>
					<div class="absolute inset-0 grid place-items-center">
						<div class="grid size-16 place-items-center rounded-full bg-white/5 text-zinc-500 ring-1 ring-white/10">
							{#if item.slot === 'frame'}
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="size-7"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></svg>
							{:else if item.slot === 'effect'}
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" class="size-7"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" /></svg>
							{:else if item.slot === 'boost'}
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-7"><path d="M13 2 3 14h7l-1 8 10-12h-7z" /></svg>
							{:else}
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-7"><path d="M4 7V4h16v3" /><path d="M9 20h6" /><path d="M12 4v16" /></svg>
							{/if}
						</div>
					</div>

					<span class="absolute top-1.5 left-1.5 flex h-5 items-center gap-1 rounded-md bg-black/70 px-1.5 text-[10px] font-black text-white tabular-nums">
						<span class="text-[9px] text-primary">◆</span>{item.price}
					</span>

					{#if item.rarity !== 'common'}
						<span class="absolute top-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-black tracking-wider uppercase {rarityChip[item.rarity]}">{item.rarity}</span>
					{/if}

					{#if item.views}
						<span class="absolute bottom-1.5 left-1.5 flex items-center gap-1 text-[9px] font-bold text-zinc-400">
							<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
							{item.views}
						</span>
					{/if}

					{#if isOwned}
						<span class="absolute inset-0 grid place-items-center bg-black/60 text-[11px] font-black tracking-widest text-primary uppercase">Owned</span>
					{/if}
				</div>

<div class="p-2.5">
<h3 class="truncate text-[13px] font-bold text-white">{item.name}</h3>
<p class="mt-0.5 truncate text-[10px] font-semibold text-zinc-500">
<span class={rarityTone[item.rarity]}>{item.price} Selenite</span>
· {item.collection}
</p>
</div>
<button class="absolute inset-0 z-10" aria-label={isOwned ? `${item.name} (owned)` : `Buy ${item.name} for ${item.price} Selenite`} disabled={isOwned} onclick={() => buy(item)}></button>
			</li>
		{:else}
			<li class="col-span-full rounded-xl border border-dashed border-white/10 py-16 text-center text-sm text-zinc-500">No items match those filters.</li>
		{/each}
	</ul>
</div>
