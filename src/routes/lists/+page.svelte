<script lang="ts">
	import { page } from '$app/state';
	import { goto, invalidateAll } from '$app/navigation';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import { del, patch, post } from '$lib/api';
	import { ui, toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let creating = $state(false);
	let name = $state('');
	let isPublic = $state(true);
	let busy = $state(false);

	const detail = $derived(data.detail as any);
	const items = $derived<any[]>(detail?.items ?? []);

	async function create(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim() || busy) return;
		busy = true;
		try {
			const res = await post<{ listId: string }>('/api/v1/lists', { name: name.trim(), isPublic });
			name = '';
			creating = false;
			toasts.push('List created', 'Add titles from any anime page.');
			await invalidateAll();
			await goto(`/lists?folder=${res.listId}`);
		} catch (err) {
			toasts.push(
				'Could not create list',
				err instanceof Error ? err.message : 'Try again',
				'error'
			);
		} finally {
			busy = false;
		}
	}

	async function removeList(id: string) {
		if (!confirm('Delete this list? The titles stay in your watchlist.')) return;
		await del(`/api/v1/lists/${encodeURIComponent(id)}`).catch(() => {});
		await goto('/lists');
		await invalidateAll();
	}

	async function toggleVisibility(id: string, next: boolean) {
		await patch(`/api/v1/lists/${encodeURIComponent(id)}`, { isPublic: next }).catch(() => {});
		await invalidateAll();
	}

	async function removeItem(animeId: string) {
		if (!data.folder) return;
		await del(`/api/v1/lists/${encodeURIComponent(data.folder)}/items`).catch(() => {});
		await invalidateAll();
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>My Lists · CloudHub</title>
</svelte:head>

<div class="mx-auto max-w-6xl px-4 pt-20 pb-16">
	{#if !data.signedIn}
		<div class="rounded-xl border border-dashed border-white/10 py-16 text-center">
			<p class="text-sm text-zinc-400">Sign in to build custom lists.</p>
			<button
				class="mt-4 h-9 rounded-md bg-primary px-4 text-sm font-semibold text-black"
				onclick={() => (ui.authOpen = true)}>Sign In</button
			>
		</div>
	{:else if detail}
		<nav class="mb-3 text-xs text-zinc-500" aria-label="Breadcrumb">
			<a href="/lists" class="hover:text-white">My Lists</a>
			<span aria-hidden="true">/</span>
			<span class="text-zinc-300">{detail.list.name}</span>
		</nav>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl font-black text-white">{detail.list.name}</h1>
				<p class="mt-1 text-sm text-zinc-500">
					{detail.list.itemCount} titles · {detail.list.isPublic ? 'Public' : 'Private'}
				</p>
			</div>
			<div class="flex items-center gap-2">
				<button
					class="h-9 rounded-md border border-white/10 px-3 text-xs font-semibold text-zinc-300 hover:text-white"
					onclick={() => toggleVisibility(detail.list.listId, !detail.list.isPublic)}
				>
					Make {detail.list.isPublic ? 'private' : 'public'}
				</button>
				<button
					class="h-9 rounded-md border border-red-500/30 px-3 text-xs font-semibold text-red-400 hover:bg-red-500/10"
					onclick={() => removeList(detail.list.listId)}>Delete list</button
				>
			</div>
		</div>

		{#if items.length}
			<div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
				{#each items as anime, __key (anime.anime_id + ':' + __key)}
					<div class="group/item relative">
						<AnimeCard {anime} showRemove onremove={() => removeItem(anime.anime_id)} />
					</div>
				{/each}
			</div>
		{:else}
			<div class="mt-8 rounded-xl border border-dashed border-white/10 py-16 text-center">
				<p class="text-sm text-zinc-400">
					This list is empty. Use “Add to list” on any anime page.
				</p>
				<a
					href="/search"
					class="mt-4 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-semibold text-black"
					>Browse anime</a
				>
			</div>
		{/if}
	{:else}
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div>
				<h1 class="text-2xl font-black text-white">My Lists</h1>
				<p class="mt-1 text-sm text-zinc-500">Curated folders that sit alongside your watchlist.</p>
			</div>
			<button
				class="h-9 rounded-md bg-primary px-4 text-sm font-semibold text-black"
				onclick={() => (creating = !creating)}
			>
				{creating ? 'Cancel' : 'New list'}
			</button>
		</div>

		{#if creating}
			<form
				class="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 p-3"
				onsubmit={create}
			>
				<label class="sr-only" for="list-name">List name</label>
				<input
					id="list-name"
					bind:value={name}
					maxlength="60"
					placeholder="Best of 2026"
					class="h-9 flex-1 rounded-md border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
				/>
				<label class="flex items-center gap-2 text-xs text-zinc-400">
					<input type="checkbox" bind:checked={isPublic} class="accent-primary" /> Public
				</label>
				<button
					class="h-9 rounded-md bg-primary px-4 text-sm font-semibold text-black disabled:opacity-50"
					disabled={busy || !name.trim()}>Create</button
				>
			</form>
		{/if}

		{#if data.lists.length}
			<ul class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each data.lists as list, __key (list.listId + ':' + __key)}
					<li>
						<a
							href="/lists?folder={list.listId}"
							class="flex items-center justify-between rounded-lg border border-white/10 bg-zinc-900/60 px-4 py-3 transition hover:border-primary/40 hover:bg-zinc-900"
						>
							<span>
								<span class="block text-sm font-semibold text-zinc-100">{list.name}</span>
								<span class="text-[11px] text-zinc-500"
									>{list.itemCount} titles · {list.isPublic ? 'Public' : 'Private'}</span
								>
							</span>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								class="size-4 text-zinc-600"
								aria-hidden="true"><use href="#pr-icon-chevron-right"></use></svg
							>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="mt-8 rounded-xl border border-dashed border-white/10 py-16 text-center">
				<p class="text-sm text-zinc-400">
					No lists yet. Create one to group titles by mood, season or studio.
				</p>
			</div>
		{/if}
	{/if}
</div>
