<script lang="ts">
	import { page } from '$app/state';
	import { titleOf } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);
	const rank = $derived(data.user?.rank);
	const title = $derived(data.user?.title);
	const watching = $derived(data.watching ?? []);
	let tab = $state<'overview' | 'watchlist' | 'badges'>('overview');

	const pct = $derived(rank ? Math.min(100, Math.round(((user?.xp ?? 0) / (rank.next ?? user?.xp + 1)) * 100)) : 0);
</script>

<svelte:head>
	<title>{user?.username ?? 'Profile'} — Re:ANIME</title>
</svelte:head>

{#if user}
	<div class="relative">
		<div class="relative h-40 w-full overflow-hidden sm:h-56">
			{#if user.banner}
				<img src={user.banner} alt="" class="h-full w-full object-cover" />
			{:else}
				<div class="h-full w-full bg-gradient-to-r from-primary/30 via-primary/10 to-transparent"></div>
			{/if}
			<div class="absolute inset-0 bg-gradient-to-t from-black to-transparent"></div>
		</div>

		<div class="mx-auto max-w-4xl px-4">
			<div class="-mt-12 flex flex-col items-center gap-4 sm:flex-row sm:items-end">
				<div class="relative">
					<img src={user.pfp || '/placeholder.svg'} alt="" class="size-24 rounded-full border-4 border-black bg-zinc-800 object-cover" />
					<span class="absolute -right-1 -bottom-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-black text-black">Lv {user.level}</span>
				</div>
				<div class="flex-1 text-center sm:text-left">
					<h1 class="text-2xl font-black text-white">{user.username}</h1>
					<p class="text-sm text-zinc-400">{title ?? rank?.name} · joined {user.ago}</p>
				</div>
				<a href="/profile/preferences" class="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/30 hover:text-white">Edit profile</a>
			</div>

			<div class="mt-5 rounded-xl border border-white/5 bg-white/[0.02] p-4">
				<div class="flex items-center justify-between text-xs text-zinc-400">
					<span class="font-semibold text-zinc-200">Level {user.level}</span>
					<span>{(user.xp ?? 0).toLocaleString()} / {(rank?.next ?? user.xp).toLocaleString()} XP</span>
				</div>
				<div class="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
					<div class="h-full rounded-full bg-primary transition-[width] duration-500" style="width:{pct}%"></div>
				</div>
				<div class="mt-3 grid grid-cols-3 gap-2 text-center">
					{#each [['Selenite', user.selenite ?? 0], ['Badges', (user.badges ?? []).length], ['Level', user.level]] as [label, value]}
						<div class="rounded-lg bg-black/40 py-2">
							<p class="text-lg font-black text-white">{value}</p>
							<p class="text-[10px] font-bold tracking-widest text-zinc-500 uppercase">{label}</p>
						</div>
					{/each}
				</div>
			</div>

			{#if user.bio}
				<p class="mt-4 text-sm leading-relaxed text-zinc-300">{user.bio}</p>
			{/if}

			<div class="mt-6 flex items-center gap-2 border-b border-white/5">
				{#each [['overview', 'Overview'], ['watchlist', 'Continue watching'], ['badges', 'Badges']] as [key, label]}
					<button
						class="-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors {tab === key
							? 'border-primary text-primary'
							: 'border-transparent text-zinc-400 hover:text-white'}"
						onclick={() => (tab = key as any)}>{label}</button
					>
				{/each}
			</div>

			<div class="py-6">
				{#if tab === 'watchlist'}
					{#if watching.length}
						<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
							{#each watching as row (row.continueId)}
								<a href="/watch/{row.animeId}?ep={row.episodeId}" class="group">
									<div class="aspect-video overflow-hidden rounded-lg bg-zinc-900">
										<img src={row.anime?.cover_image?.large ?? ''} alt="" class="h-full w-full object-cover transition-transform group-hover:scale-105" loading="lazy" />
									</div>
									<p class="mt-1 line-clamp-1 text-xs font-medium text-zinc-200">{row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId}</p>
								</a>
							{/each}
						</div>
					{:else}
						<p class="py-10 text-center text-sm text-zinc-500">Nothing in progress.</p>
					{/if}
				{:else if tab === 'badges'}
					<div class="flex flex-wrap gap-2">
						{#each user.badges ?? [] as badge}
							<span class="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200">{badge}</span>
						{:else}
							<p class="text-sm text-zinc-500">No badges yet.</p>
						{/each}
					</div>
				{:else}
					<div class="space-y-3">
						{#each data.levelUps?.levelUps ?? [] as item (item.level)}
							<div class="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3">
								<span class="grid size-9 place-items-center rounded-lg bg-primary/15 text-xs font-black text-primary">Lv{item.level}</span>
								<div>
									<p class="text-sm font-semibold text-zinc-200">{item.title ?? 'Level up'}</p>
									<p class="text-[11px] text-zinc-500">{item.reward ?? 'New rewards unlocked'}</p>
								</div>
							</div>
						{:else}
							<p class="py-8 text-center text-sm text-zinc-500">Watch more anime to level up.</p>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}
