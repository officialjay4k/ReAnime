<script lang="ts">
	import { page } from '$app/state';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import { del, patch, titleOf } from '$lib/api';
	import { ui, toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const FOLDERS = [
		['Watching', 'Watching', 'text-primary'],
		['Rewatching', 'Rewatching', 'text-sky-400'],
		['Planning', 'Planning', 'text-amber-500'],
		['Completed', 'Completed', 'text-green-500'],
		['Paused', 'Paused', 'text-purple-500'],
		['Dropped', 'Dropped', 'text-red-500']
	] as const;

	let entries = $state<any[]>([]);
	let seeded = $state('');
	let query = $state('');
	let sort = $state<'updated' | 'title' | 'score' | 'added'>('updated');
	let view = $state<'list' | 'grid'>('list');
	let openNotes = $state<string | null>(null);

	$effect(() => {
		const stamp = `${data.folder}:${(data.entries ?? []).length}:${(data.entries ?? [])[0]?.updated_at ?? ''}`;
		if (stamp !== seeded) {
			seeded = stamp;
			entries = (data.entries ?? []).map((row: any) => ({ ...row }));
		}
	});

	const activeFolder = $derived<string>(data.folder ?? 'All');
	const filtered = $derived(
		entries.filter((row) => {
			if (!query.trim()) return true;
			const anime = row.anime;
			const title = anime ? `${titleOf(anime, ui.romajiTitles)} ${anime.title?.romaji ?? ''}` : '';
			return title.toLowerCase().includes(query.trim().toLowerCase());
		})
	);
	const sorted = $derived(
		[...filtered].sort((a, b) => {
			if (sort === 'title')
				return titleOf(a.anime ?? {}, ui.romajiTitles).localeCompare(
					titleOf(b.anime ?? {}, ui.romajiTitles)
				);
			if (sort === 'score') return (b.score ?? 0) - (a.score ?? 0);
			if (sort === 'added') return String(b.added_at).localeCompare(String(a.added_at));
			return String(b.updated_at).localeCompare(String(a.updated_at));
		})
	);
	const counts = $derived<Record<string, number>>(data.folderCounts ?? { All: 0 });

	const folderHref = (folder: string) =>
		folder === 'All' ? '/watchlist' : `/watchlist?folder=${folder}`;

	async function save(row: any, body: Record<string, unknown>) {
		const previous = { ...row };
		Object.assign(row, body, { updated_at: new Date().toISOString() });
		try {
			await patch(`/api/v1/watchlist/${encodeURIComponent(row.anime_id)}`, body);
		} catch (err) {
			Object.assign(row, previous);
			toasts.push('Watchlist', err instanceof Error ? err.message : 'Could not save', 'error');
		}
	}

	async function remove(row: any) {
		const index = entries.findIndex((e) => e.anime_id === row.anime_id);
		entries = entries.filter((e) => e.anime_id !== row.anime_id);
		try {
			await del(`/api/v1/watchlist/${encodeURIComponent(row.anime_id)}`);
			toasts.push('Removed', `${titleOf(row.anime ?? {}, ui.romajiTitles)} left your watchlist`);
		} catch {
			entries = [...entries.slice(0, index), row, ...entries.slice(index)];
			toasts.push('Watchlist', 'Could not remove the title', 'error');
		}
	}

	const step = (row: any, delta: number) => {
		const total = row.episodes || 0;
		const next = Math.max(0, Math.min(total || 9999, (row.progress ?? 0) + delta));
		void save(row, { progress: next });
	};
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Watchlist | CloudHub</title>
</svelte:head>

<div class="mx-auto max-w-6xl px-4 pt-20 pb-16">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="text-2xl font-black text-white">Watchlist</h1>
			<p class="mt-1 text-sm text-zinc-500">
				{counts.All ?? 0} titles saved. Statuses sync with AniList and MyAnimeList when connected.
			</p>
		</div>
		<div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
			<label class="sr-only" for="watchlist-search">Search your watchlist</label>
			<input
				id="watchlist-search"
				type="search"
				bind:value={query}
				placeholder="Filter titles"
				class="h-9 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none sm:w-44"
			/>
			<label class="sr-only" for="watchlist-sort">Sort</label>
			<select
				id="watchlist-sort"
				bind:value={sort}
				class="h-9 rounded-md border border-white/10 bg-zinc-900 px-2 text-sm text-zinc-200 focus:outline-none"
			>
				<option value="updated">Last updated</option>
				<option value="title">Title</option>
				<option value="score">Score</option>
				<option value="added">Recently added</option>
			</select>
			<div class="flex overflow-hidden rounded-md border border-white/10">
				<button
					class="h-9 px-2.5 text-xs font-semibold transition {view === 'list'
						? 'bg-primary text-black'
						: 'text-zinc-400 hover:text-white'}"
					onclick={() => (view = 'list')}
					aria-pressed={view === 'list'}>List</button
				>
				<button
					class="h-9 px-2.5 text-xs font-semibold transition {view === 'grid'
						? 'bg-primary text-black'
						: 'text-zinc-400 hover:text-white'}"
					onclick={() => (view = 'grid')}
					aria-pressed={view === 'grid'}>Grid</button
				>
			</div>
		</div>
	</div>

	<nav
		class="mt-5 flex flex-wrap gap-1 border-b border-white/10 pb-px"
		aria-label="Watchlist folders"
	>
		<a
			href={folderHref('All')}
			class="rounded-t-md px-3 py-2 text-sm font-semibold transition {activeFolder === 'All'
				? 'border-b-2 border-primary text-white'
				: 'text-zinc-400 hover:text-white'}"
		>
			All <span class="ml-1 text-[11px] text-zinc-500">{counts.All ?? 0}</span>
		</a>
		{#each FOLDERS as [id, label, color], __row (id + ':' + __row)}
			<a
				href={folderHref(id)}
				class="rounded-t-md px-3 py-2 text-sm font-semibold transition {activeFolder === id
					? `border-b-2 border-primary ${color}`
					: 'text-zinc-400 hover:text-white'}"
			>
				{label} <span class="ml-1 text-[11px] text-zinc-500">{counts[id] ?? 0}</span>
			</a>
		{/each}
	</nav>

	{#if !data.signedIn}
		<div class="mt-10 rounded-xl border border-dashed border-white/10 py-16 text-center">
			<p class="text-sm text-zinc-400">Sign in to keep a watchlist.</p>
			<button
				class="mt-4 h-9 rounded-md bg-primary px-4 text-sm font-semibold text-black"
				onclick={() => (ui.authOpen = true)}>Sign In</button
			>
		</div>
	{:else if !sorted.length}
		<div class="mt-10 rounded-xl border border-dashed border-white/10 py-16 text-center">
			<p class="text-sm text-zinc-400">
				{query
					? 'No titles match that filter.'
					: 'Nothing here yet. Hover a card and pick a status.'}
			</p>
			<a
				href="/search"
				class="mt-4 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-semibold text-black"
				>Browse anime</a
			>
		</div>
	{:else if view === 'grid'}
		<div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
			{#each sorted as row, __key (row.anime_id + ':' + __key)}
				<AnimeCard
					anime={row.anime}
					progress={row.progress}
					showRemove
					onremove={() => remove(row)}
				/>
			{/each}
		</div>
	{:else}
		<ul class="mt-4 divide-y divide-white/[0.06]">
			{#each sorted as row, __key (row.anime_id + ':' + __key)}
				<li class="flex gap-3 py-3">
					<a
						href="/anime/{row.anime_id}"
						class="relative block w-[52px] shrink-0 overflow-hidden rounded-md bg-zinc-900"
						style="aspect-ratio:2/3"
						aria-label={titleOf(row.anime ?? {}, ui.romajiTitles)}
					>
						<img
							src={row.anime?.cover_image?.medium ?? row.anime?.cover_image?.large ?? ''}
							alt=""
							class="h-full w-full object-cover"
							loading="eager"
						/>
					</a>

					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div class="min-w-0">
								<a
									href="/anime/{row.anime_id}"
									class="line-clamp-1 text-sm font-semibold text-zinc-100 hover:text-primary"
									>{row.anime ? titleOf(row.anime, ui.romajiTitles) : row.anime_id}</a
								>
								<p class="mt-0.5 text-[11px] text-zinc-500">
									{row.anime?.format ?? ''}{row.anime?.season_year
										? ` · ${row.anime.season_year}`
										: ''}{row.anime?.episodes ? ` · ${row.anime.episodes} episodes` : ''}
								</p>
							</div>
							<div class="flex items-center gap-1.5">
								<a
									href="/watch/{row.anime_id}?ep={Math.min(
										row.progress + 1 || 1,
										row.episodes || 9999
									)}"
									class="inline-flex h-7 items-center rounded bg-primary px-2 text-[11px] font-bold text-black"
								>
									{row.progress > 0 ? `Resume ep ${row.progress}` : 'Start'}
								</a>
								<button
									class="rounded p-1 text-zinc-500 transition hover:text-red-400"
									aria-label="Remove from watchlist"
									onclick={() => remove(row)}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										class="size-4"
										aria-hidden="true"><use href="#pr-icon-x"></use></svg
									>
								</button>
							</div>
						</div>

						<div class="mt-2 flex flex-wrap items-center gap-2">
							<label class="sr-only" for="status-{row.anime_id}">Status</label>
							<select
								id="status-{row.anime_id}"
								value={row.status}
								onchange={(event) => save(row, { status: event.currentTarget.value })}
								class="h-7 min-w-[108px] rounded border border-white/10 bg-zinc-900 px-1.5 text-[11px] text-zinc-200 focus:border-primary focus:outline-none"
							>
								{#each FOLDERS as [id, label], __row (id + ':' + __row)}
									<option value={id}>{label}</option>
								{/each}
							</select>

							<div
								class="inline-flex h-7 items-center overflow-hidden rounded border border-white/10"
							>
								<button
									class="h-full px-1.5 text-zinc-400 hover:text-white disabled:opacity-30"
									disabled={row.progress <= 0}
									aria-label="One episode less"
									onclick={() => step(row, -1)}>−</button
								>
								<span class="min-w-[52px] text-center text-[11px] tabular-nums text-zinc-300"
									>{row.progress} / {row.episodes || '?'}</span
								>
								<button
									class="h-full px-1.5 text-zinc-400 hover:text-white disabled:opacity-30"
									disabled={row.episodes > 0 && row.progress >= row.episodes}
									aria-label="One episode more"
									onclick={() => step(row, 1)}>+</button
								>
							</div>

							<label class="sr-only" for="score-{row.anime_id}">Score</label>
							<select
								id="score-{row.anime_id}"
								value={String(row.score ?? 0)}
								onchange={(event) => save(row, { score: Number(event.currentTarget.value) })}
								class="h-7 min-w-[108px] rounded border border-white/10 bg-zinc-900 px-1.5 text-[11px] text-zinc-200 focus:border-primary focus:outline-none"
							>
								<option value="0">No score</option>
								{#each Array.from({ length: 10 }, (_, i) => 10 - i) as value, __key (value + ':' + __key)}
									<option value={String(value)}>{value}</option>
								{/each}
							</select>

							<button
								class="h-7 rounded border border-white/10 px-2 text-[11px] text-zinc-400 transition hover:text-white"
								aria-expanded={openNotes === row.anime_id}
								onclick={() => (openNotes = openNotes === row.anime_id ? null : row.anime_id)}
							>
								{row.notes ? 'Notes' : 'Add note'}
							</button>
						</div>

						{#if openNotes === row.anime_id}
							<textarea
								class="mt-2 w-full rounded border border-white/10 bg-zinc-900 p-2 text-xs text-zinc-200 focus:outline-none"
								rows="3"
								placeholder="Why you saved it, where you left off…"
								value={row.notes}
								onblur={(event) => save(row, { notes: event.currentTarget.value })}
							></textarea>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
