<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);
	let slot = $state<'all' | 'frame' | 'nameplate' | 'effect'>('all');

	const items = $derived((data.items ?? []).filter((i: any) => slot === 'all' || i.slot === slot));
	const owned = $derived(user?.shopOwned ?? []);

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
	<title>Shop — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-5xl px-4 pt-20 pb-10">
	<header class="mb-6 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="text-3xl font-black tracking-tight text-white">Shop</h1>
			<p class="mt-1 text-sm text-zinc-500">Frames, nameplates and profile effects</p>
		</div>
		<div class="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5">
			<span class="text-lg">◆</span>
			<span class="text-sm font-bold text-primary tabular-nums">{(user?.selenite ?? 0).toLocaleString()}</span>
			<span class="text-[11px] font-bold tracking-widest text-zinc-500 uppercase">Selenite</span>
		</div>
	</header>

	<div class="mb-5 flex items-center gap-1 text-xs font-semibold">
		{#each [['all', 'All'], ['frame', 'Frames'], ['nameplate', 'Nameplates'], ['effect', 'Effects']] as [key, label]}
			<button class="rounded px-2.5 py-1 {slot === key ? 'bg-white/10 text-primary' : 'text-zinc-500 hover:text-white'}" onclick={() => (slot = key as any)}>{label}</button>
		{/each}
	</div>

	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
		{#each items as item (item.id)}
			<div class="group overflow-hidden rounded-xl border border-white/5 bg-[#0a0a0a] transition-colors hover:border-white/15">
				<div class="grid aspect-[4/3] place-items-center bg-gradient-to-br from-white/[0.06] to-transparent p-3">
					{#if item.slot === 'frame'}
						<div class="rounded-full p-1" style="background:linear-gradient(135deg,{item.colors?.[0] ?? '#22c55e'},{item.colors?.[1] ?? '#0ea5e9'})">
							<img src={user?.pfp || '/placeholder.svg'} alt="" class="size-14 rounded-full border-2 border-black bg-zinc-800 object-cover" />
						</div>
					{:else if item.slot === 'nameplate'}
						<span class="rounded px-3 py-1 text-sm font-black text-black" style="background:linear-gradient(90deg,{item.colors?.[0] ?? '#fbbf24'},{item.colors?.[1] ?? '#f97316'})">{user?.username ?? 'username'}</span>
					{:else}
						<span class="text-3xl">{item.icon ?? '✦'}</span>
					{/if}
				</div>
				<div class="p-3">
					<h2 class="truncate text-sm font-bold text-white">{item.name}</h2>
					<p class="text-[11px] text-zinc-500 capitalize">{item.slot} · {item.rarity ?? 'common'}</p>
					<button
						class="mt-2 w-full rounded-lg py-1.5 text-xs font-bold transition {owned.includes(item.id)
							? 'border border-white/10 text-zinc-400'
							: 'bg-primary text-black hover:brightness-110'}"
						disabled={owned.includes(item.id)}
						onclick={() => buy(item)}
					>
						{owned.includes(item.id) ? 'Owned' : `◆ ${item.price}`}
					</button>
				</div>
			</div>
		{:else}
			<p class="col-span-full py-16 text-center text-sm text-zinc-500">Nothing in this category yet.</p>
		{/each}
	</div>
</div>
