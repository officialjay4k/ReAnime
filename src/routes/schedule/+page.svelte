<script lang="ts">
	import { page } from '$app/state';
	import { titleOf } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);

	const now = new Date();
	const today = (now.getUTCDay() + 6) % 7;
	let selected = $state(today);
	let audio = $state<'all' | 'sub' | 'dub'>('all');

	const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
	const day = $derived(data.schedule?.[selected]);
	const rows = $derived(
		(day?.episodes ?? []).filter((row: any) => audio === 'all' || (row.language ?? 'sub') === audio)
	);

	const at = (offset: number) => {
		const d = new Date(now);
		d.setUTCDate(d.getUTCDate() + offset);
		return d.getUTCDate();
	};

	const timeLabel = (row: any) => row.airing_at ?? '13:01';
</script>

<svelte:head>
	<title>Weekly Schedule — Re:ANIME</title>
</svelte:head>

<div class="px-4 pt-20 pb-10">
	<header class="mb-8 text-center">
		<h1 class="text-3xl font-black tracking-tight text-white sm:text-4xl">Weekly Schedule</h1>
		<p class="mt-1 text-sm text-zinc-500">Keep track of your favorite anime airing times</p>
	</header>

	<div class="mb-4 flex items-center justify-center gap-1.5">
		{#each labels as label, i}
			<button
				class="day-tile c-1146xe6 {i === selected ? 'bg-primary text-black' : 'bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white'} flex h-[52px] w-[52px] flex-col items-center justify-center gap-0.5 transition-colors"
				aria-label="{label} {at(i - today)}"
				aria-pressed={i === selected}
				onclick={() => (selected = i)}
			>
				<span class="text-[9px] font-bold tracking-[0.12em]">{label}</span>
				<span class="text-lg leading-none font-black">{at(i - today)}</span>
			</button>
		{/each}
	</div>

	<div class="mb-8 flex items-center justify-center gap-2 text-xs font-semibold">
		{#each ['all', 'sub', 'dub'] as name}
			<button
				class="rounded px-2 py-1 capitalize transition-colors {audio === name ? 'bg-white/10 text-primary' : 'text-zinc-500 hover:text-white'}"
				onclick={() => (audio = name as any)}>{name}</button
			>
		{/each}
	</div>

	<div class="relative mx-auto max-w-5xl">
		<div class="absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-white/10 md:block"></div>

		<ul class="space-y-4 md:space-y-0">
			{#each rows as row, i (row.anime_id + row.episode_number)}
				{@const left = i % 2 === 0}
				<li class="relative md:flex md:min-h-[120px] md:items-center {left ? 'md:justify-start' : 'md:justify-end'}">
					<span class="absolute top-1/2 left-1/2 hidden size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/20 md:block" aria-hidden="true"></span>

					<div class="md:w-1/2 {left ? 'md:pr-10' : 'md:order-2 md:pl-10'}">
						<a
							href="/watch/{row.anime_id}?ep={row.episode_number}"
							class="sched-row c-1146xe6 group relative flex gap-3 rounded-xl border border-white/5 bg-[#0a0a0a] p-3 transition duration-300 hover:-translate-y-0.5 hover:border-white/20 {row.status === 'delayed' ? 'is-delayed' : ''}"
						>
							<div class="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-zinc-900 sm:w-36">
								{#if row.cover_image}
									<img src={row.cover_image} alt="" class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
								{/if}
								{#if row.status === 'delayed'}
									<span class="absolute inset-0 grid place-items-center bg-black/60 text-[10px] font-black tracking-widest text-red-400 uppercase">Delayed</span>
								{/if}
							</div>
							<div class="min-w-0 flex-1">
								<h3 class="line-clamp-1 text-sm font-bold text-white">{row.title.user_preferred || row.title.romaji}</h3>
								<p class="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">{row.description ?? ''}</p>
								<div class="mt-1.5 flex flex-wrap gap-1">
									{#each (row.genres ?? []).slice(0, 3) as genre}
										<span class="rounded border border-white/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-zinc-400 uppercase">{genre}</span>
									{/each}
								</div>
							</div>
						</a>
					</div>

					<div class="mt-2 flex items-center justify-between gap-2 text-right md:mt-0 md:w-1/2 {left ? 'md:order-2 md:justify-start md:pl-10 md:text-left' : 'md:pr-10'}">
						<div class={left ? '' : 'md:order-2 md:text-right'}>
							<p class="text-sm font-semibold text-white">{timeLabel(row)}</p>
							<p class="text-[10px] font-bold tracking-widest text-zinc-500 uppercase">
								Episode {row.episode_number} of {row.total_episodes ?? '?'}
								{#if row.status === 'delayed'}<span class="ml-1 text-red-400">Delayed</span>{/if}
							</p>
						</div>
						<span class="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-black tracking-widest text-primary uppercase md:hidden">{row.language ?? 'sub'}</span>
					</div>
				</li>
			{:else}
				<li class="py-16 text-center text-sm text-zinc-500">Nothing airing that day.</li>
			{/each}
		</ul>
	</div>
</div>
