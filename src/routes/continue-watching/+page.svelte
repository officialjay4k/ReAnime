<script lang="ts">
	import { page } from '$app/state';
	import { del } from '$lib/api';
	import { titleOf } from '$lib/api';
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

<div class="mx-auto max-w-6xl px-4 pt-20 pb-10">
	<h1 class="mb-6 text-2xl font-black text-white">Continue Watching</h1>

	{#if items.length}
		<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
			{#each items as row, __key (row.continueId + ':' + __key)}
				<div class="group relative">
					<a href="/watch/{row.animeId}?ep={row.episodeId}&lang={row.language}" class="block">
						<div class="relative aspect-video overflow-hidden rounded-lg bg-zinc-900">
							<img
								src={row.anime?.banner_image || row.anime?.cover_image?.large || ''}
								alt=""
								class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
								loading="eager"
							/>
							<span
								class="absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white"
								>EP {row.episodeId}</span
							>
							<div class="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
								<div
									class="h-full bg-primary"
									style="width:{Math.min(100, row.progress ?? 0)}%"
								></div>
							</div>
						</div>
						<h2
							class="mt-2 line-clamp-1 text-sm font-medium text-zinc-200 group-hover:text-primary"
						>
							{row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId}
						</h2>
						<p class="text-[11px] text-zinc-500">
							{clock(row.currentTime)} / {clock(row.duration)} · {row.language}
						</p>
					</a>
					<button
						class="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
						aria-label="Remove"
						onclick={() => remove(row.continueId)}
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							class="size-3.5"
							aria-hidden="true"><use href="#pr-icon-x"></use></svg
						>
					</button>
				</div>
			{/each}
		</div>
	{:else}
		<p
			class="rounded-xl border border-dashed border-white/10 py-20 text-center text-sm text-zinc-500"
		>
			Nothing in progress. Start watching something and it shows up here.
		</p>
	{/if}
</div>
