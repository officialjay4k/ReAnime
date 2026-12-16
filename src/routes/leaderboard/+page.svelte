<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const all = $derived<any[]>(data.leaderboard ?? []);
	const order = [1, 0, 2];
	const podium = $derived(order.map((i) => all[i]).filter(Boolean));
	const rest = $derived(all.slice(3, 10));
	const xp = (v: number) => (v ?? 0).toLocaleString('en-US');
</script>

<svelte:head>
	<title>Global Ranking - Re:ANIME</title>
	<meta name="description" content="The weekly Re:ANIME global ranking: the members with the most XP this season." />
</svelte:head>

<div class="min-h-screen bg-[#06070a] pt-16 pb-0 text-white">
	<div class="mx-auto max-w-[1500px] px-4 pt-2">
		<div class="grid grid-cols-[190px_minmax(0,1fr)_190px] items-start gap-6 max-lg:grid-cols-1">
			<aside class="max-lg:order-2">
				<h2 class="text-[11px] font-black tracking-[0.2em] text-zinc-400 uppercase">Op Comments</h2>
				<ul class="mt-3 space-y-2.5">
					{#each [
						['fanatical_otaku', 'the best arc was the one with the boat'],
						['mugi', 'weekly reminder that subs > dubs'],
						['riz', 'finished 24 episodes in one sitting, no regrets'],
						['0xLain', 'snowflake theme is undefeated']
					] as [who, what]}
						<li class="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
							<p class="text-[10px] font-bold text-primary">{who}</p>
							<p class="mt-1 line-clamp-2 text-[10px] leading-snug text-zinc-400">{what}</p>
						</li>
					{/each}
				</ul>
			</aside>

			<div class="max-lg:order-1">
				<header class="text-center">
					<h1 class="text-[38px] leading-none font-black tracking-tight text-white italic">
						GLOBAL RANKING
					</h1>
					<p class="mt-2 text-[10px] font-black tracking-[0.25em] text-zinc-500 uppercase">
						This week <span class="mx-1 text-zinc-700">·</span> Top {all.length}
					</p>
				</header>

				<div class="mt-6 flex items-end justify-center gap-3">
					{#each podium as user, i}
						{@const first = i === 1}
						<a
							href="/profile/{user.username}"
							class="relative flex w-[150px] flex-col items-center rounded-xl border bg-gradient-to-b from-white/[0.06] to-transparent px-3 pt-6 pb-4 transition-transform hover:-translate-y-0.5 {first
								? 'border-primary/70 shadow-[0_0_32px_-6px_rgba(163,255,18,0.45)] w-[168px]'
								: 'border-white/10 opacity-80'}"
						>
							<span class="absolute -top-3 left-1/2 -translate-x-1/2 text-[18px]">{first ? '🥇' : i === 0 ? '🥈' : '🥉'}</span>
							<div class="size-12 overflow-hidden rounded-lg border border-white/10 bg-zinc-800">
								<img src={user.pfp || '/placeholder.svg'} alt="" class="h-full w-full object-cover" />
							</div>
							<p class="mt-2 max-w-full truncate text-[12px] font-bold text-white">{user.username}</p>
							<p class="mt-3 text-[8px] font-black tracking-[0.2em] text-zinc-500 uppercase">Total XP</p>
							<p class="text-[15px] font-black tabular-nums text-white">{xp(user.xp)}</p>
						</a>
					{/each}
				</div>

				<div class="mt-7 flex items-center gap-3">
					<span class="h-px flex-1 bg-white/10"></span>
					<span class="text-[9px] font-black tracking-[0.3em] text-zinc-500 uppercase">The Contenders</span>
					<span class="h-px flex-1 bg-white/10"></span>
				</div>

				<div class="mt-2 flex items-center justify-end gap-8 pr-2 text-[9px] font-black tracking-[0.2em] text-zinc-500 uppercase">
					<span>XP</span><span>Lvl</span>
				</div>

				<ol class="mt-1 space-y-1">
					{#each rest as user, i (user.username)}
						<li class="group relative flex items-center gap-3 overflow-hidden rounded-sm bg-white/[0.03] py-1.5 pr-2 pl-1 transition-colors hover:bg-white/[0.06]">
							<span class="grid h-7 w-9 place-items-center bg-black/60 text-[13px] font-black italic text-zinc-300 [clip-path:polygon(12%_0,100%_0,88%_100%,0_100%)]">{user.rank}</span>
							<div class="size-6 overflow-hidden rounded-sm bg-zinc-800">
								<img src={user.pfp || '/placeholder.svg'} alt="" class="h-full w-full object-cover" />
							</div>
							<a href="/profile/{user.username}" class="min-w-0 flex-1 truncate text-[12px] font-bold tracking-wide text-zinc-200 uppercase hover:text-primary">{user.username}</a>
							<span class="w-20 text-right text-[12px] font-bold tabular-nums text-primary">{xp(user.xp)}</span>
							<span class="w-10 text-right text-[11px] font-bold tabular-nums text-zinc-400">{user.level}</span>
						</li>
					{/each}
				</ol>
			</div>

			<aside class="max-lg:order-3">
				<h2 class="text-[11px] font-black tracking-[0.2em] text-zinc-400 uppercase">Top Anime</h2>
				<ul class="mt-3 space-y-2.5">
					{#each (data.topAnime ?? []).slice(0, 5) as a (a.anime_id)}
						<li>
							<a href="/anime/{a.anime_id}" class="flex gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2 transition-colors hover:border-white/15">
								<img src={a.cover} alt="" class="h-12 w-9 shrink-0 rounded-sm object-cover" />
								<div class="min-w-0 flex-1">
									<p class="truncate text-[10px] font-bold text-zinc-200 uppercase">{a.title}</p>
									<p class="text-[9px] text-zinc-500">{a.format} · {a.episodes} eps</p>
								</div>
							</a>
						</li>
					{/each}
				</ul>
			</aside>
		</div>
	</div>
</div>
