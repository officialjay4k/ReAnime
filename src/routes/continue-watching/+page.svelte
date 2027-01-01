<script lang="ts">
	import { page } from '$app/state';
	import { del, titleOf } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let items = $state<any[]>(data.items ?? []);

	async function remove(id: string) {
		items = items.filter((row) => row.continueId !== id);
		await del(`/api/v1/watch/progress?id=${id}`).catch(() => {});
	}
	const clock = (seconds: number) =>
		`${Math.floor((seconds ?? 0) / 60)}:${String(Math.floor((seconds ?? 0) % 60)).padStart(2, '0')}`;
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Continue Watching | CloudHub</title>
</svelte:head>

<div class="mx-auto max-w-6xl px-4 pt-24 pb-16 sm:px-6">
	<div class="mb-8">
		<p class="text-xs font-bold uppercase tracking-[0.25em] text-primary">
			Pick up where you left off
		</p>
		<h1 class="mt-2 text-4xl font-black tracking-tight text-white">Continue Watching</h1>
	</div>

	{#if items.length}
		<div class="grid grid-cols-1 gap-5 md:grid-cols-2">
			{#each items as row, __key (row.continueId + ':' + __key)}
				<div
					class="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] p-3 shadow-xl"
				>
					<a
						href={`/watch/${row.animeId}?ep=${row.episodeId}&lang=${row.language}`}
						class="flex gap-4"
					>
						<div
							class="relative aspect-video w-44 shrink-0 overflow-hidden rounded-2xl bg-zinc-900 sm:w-56"
						>
							<img
								src={row.anime?.banner_image || row.anime?.cover_image?.large || ''}
								alt=""
								class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
								loading="eager"
							/>
							<div class="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
							<span
								class="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white"
								>EP {row.episodeId}</span
							>
							<div
								class="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-black/50"
							>
								<div
									class="h-full rounded-full bg-primary"
									style={`width:${Math.min(100, row.progress ?? 0)}%`}
								></div>
							</div>
						</div>
						<div class="flex min-w-0 flex-1 flex-col justify-center py-1">
							<h2 class="line-clamp-2 text-base font-bold text-white group-hover:text-primary">
								{row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId}
							</h2>
							<p class="mt-1 text-xs text-zinc-400">
								{clock(row.currentTime)} / {clock(row.duration)} · {row.language}
							</p>
							<span
								class="mt-3 inline-flex w-fit rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-black"
								>Resume</span
							>
						</div>
					</a>
					<button
						class="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100"
						aria-label="Remove"
						onclick={() => remove(row.continueId)}>×</button
					>
				</div>
			{/each}
		</div>
	{:else}
		<div class="rounded-3xl border border-white/10 bg-white/[0.025] px-6 py-20 text-center">
			<p class="text-sm text-zinc-400">Nothing in progress yet.</p>
			<a
				href="/home"
				class="mt-4 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-bold text-black"
				>Browse anime</a
			>
		</div>
	{/if}
</div>
