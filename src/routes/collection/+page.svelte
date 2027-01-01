<script lang="ts">
	import { page } from '$app/state';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	const items = $derived(((page.data as any).items ?? []) as any[]);
</script>

<svelte:head><title>Collection | CloudHub</title></svelte:head>

<div class="mx-auto min-h-[70vh] max-w-6xl px-4 py-10 text-white sm:px-6">
	<div class="mb-8 flex items-end justify-between gap-4">
		<div>
			<p class="text-xs font-bold uppercase tracking-[0.25em] text-primary">Your CloudHub</p>
			<h1 class="mt-1 text-4xl font-black tracking-tight">Collection</h1>
			<p class="mt-2 text-sm text-zinc-400">Everything you own, kept out of the shop.</p>
		</div>
		<a
			href="/shop"
			class="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-white/5"
			>Shop</a
		>
	</div>
	{#if items.length}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each items as item, key (item.id + ':' + key)}
				<div class="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
					<div class="flex items-center justify-between gap-2">
						<h2 class="truncate font-bold text-white">{item.name}</h2>
						<span
							class="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase text-zinc-300"
							>{item.type.replace('_', ' ')}</span
						>
					</div>
					<p class="mt-1 line-clamp-2 text-xs text-zinc-500">{item.description}</p>
					<div
						class="mt-4 grid h-24 place-items-center overflow-hidden rounded-xl border border-white/10 bg-black/40"
					>
						{#if item.type === 'profile_effect'}<ProfileEffect
								id={item.id}
								layer="banner"
								paused
							/>{:else if item.type === 'nameplate'}<span
								class="rn rn-th rn-th-{item.id.replace(/^plate_/, '')} text-2xl font-black"
								>{item.name}</span
							>{:else if item.type === 'frame'}<div class="relative h-20 w-20">
								<img
									src={item.image || `/shop-frames/${item.id}.png`}
									alt=""
									class="h-full w-full rounded-xl object-cover"
									loading="eager"
								/><img
									src={item.image || `/shop-frames/${item.id}.png`}
									alt=""
									class="avatar-frame-overlay"
									loading="eager"
								/>
							</div>{:else}<span class="text-xs text-zinc-400">Cosmetic</span>{/if}
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<div class="rounded-2xl border border-white/10 bg-white/[0.025] p-10 text-center text-zinc-500">
			Nothing owned yet. Visit the shop to claim a cosmetic.
		</div>
	{/if}
</div>
