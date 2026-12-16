<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const top3 = $derived((data.leaderboard ?? []).slice(0, 3));
	const rest = $derived((data.leaderboard ?? []).slice(3));
</script>

<svelte:head>
	<title>Leaderboard — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-4xl px-4 pt-20 pb-10">
	<header class="mb-8 text-center">
		<h1 class="text-3xl font-black tracking-tight text-white">Leaderboard</h1>
		<p class="mt-1 text-sm text-zinc-500">Top watchers this season</p>
	</header>

	<div class="mb-6 grid grid-cols-3 gap-3">
		{#each top3 as user, i}
			<a href="/profile/{user.username}" class="flex flex-col items-center rounded-xl border border-white/5 bg-white/[0.02] p-4 transition-colors hover:border-primary/40">
				<span class="mb-2 text-xs font-black {i === 0 ? 'text-amber-400' : i === 1 ? 'text-zinc-300' : 'text-amber-700'}">#{user.rank}</span>
				<img src={user.pfp || '/placeholder.svg'} alt="" class="size-14 rounded-full border-2 border-white/10 bg-zinc-800 object-cover" />
				<span class="mt-2 max-w-full truncate text-sm font-bold text-white">{user.username}</span>
				<span class="text-[11px] text-zinc-500">{user.rank_tag}</span>
				<span class="mt-1 text-xs font-bold text-primary">{user.xp.toLocaleString()} XP</span>
			</a>
		{/each}
	</div>

	<ol class="overflow-hidden rounded-xl border border-white/5">
		{#each rest as user (user.username)}
			<li class="flex items-center gap-3 border-b border-white/5 bg-white/[0.01] px-4 py-2.5 last:border-0 hover:bg-white/[0.03]">
				<span class="w-8 text-xs font-bold text-zinc-500">{user.rank}</span>
				<img src={user.pfp || '/placeholder.svg'} alt="" class="size-8 rounded-full bg-zinc-800 object-cover" />
				<div class="min-w-0 flex-1">
					<a href="/profile/{user.username}" class="block truncate text-sm font-semibold text-zinc-200 hover:text-primary">{user.username}</a>
					<span class="text-[11px] text-zinc-600">{user.title}</span>
				</div>
				<span class="text-xs tabular-nums text-zinc-400">Lv {user.level}</span>
				<span class="w-24 text-right text-xs font-bold tabular-nums text-primary">{user.xp.toLocaleString()}</span>
			</li>
		{/each}
	</ol>
</div>
