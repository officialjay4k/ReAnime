<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';

	const data = $derived(page.data as any);
	let items = $state<any[]>(data.notifications ?? []);
	let filter = $state<'all' | 'unread'>('all');

	const visible = $derived(filter === 'unread' ? items.filter((n) => !n.read) : items);

	async function readAll() {
		items = items.map((n) => ({ ...n, read: true }));
		await post('/api/v1/notifications/mark-all-read', {}).catch(() => {});
	}

	async function remove(id: string) {
		items = items.filter((n) => n.id !== id);
		await post('/api/v1/notifications/delete', { id }).catch(() => {});
	}

	const icon = (type: string) =>
		type === 'friend' ? '#pr-icon-users' : type === 'comment' ? '#pr-icon-subtitles' : type === 'level' ? '#pr-icon-star' : '#pr-icon-bell';
</script>

<svelte:head>
	<title>Notifications — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-2xl px-4 pt-20 pb-10">
	<header class="mb-6 flex items-end justify-between">
		<h1 class="text-2xl font-black text-white">Notifications</h1>
		<button class="text-xs font-semibold text-zinc-400 transition-colors hover:text-white" onclick={readAll}>Mark all read</button>
	</header>

	<div class="mb-4 flex items-center gap-1 text-xs font-semibold">
		{#each ['all', 'unread'] as name}
			<button class="rounded px-2.5 py-1 capitalize {filter === name ? 'bg-white/10 text-primary' : 'text-zinc-500 hover:text-white'}" onclick={() => (filter = name as any)}>{name}</button>
		{/each}
	</div>

	{#if visible.length}
		<ul class="overflow-hidden rounded-xl border border-white/5">
			{#each visible as item (item.id)}
				<li class="flex items-start gap-3 border-b border-white/5 bg-white/[0.01] px-4 py-3 last:border-0 {item.read ? '' : 'bg-primary/[0.04]'}">
					<span class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-white/5 text-zinc-400">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><use href={icon(item.type)}></use></svg>
					</span>
					<div class="min-w-0 flex-1">
						<p class="text-sm font-semibold text-zinc-200">{item.title}</p>
						<p class="text-xs text-zinc-500">{item.body}</p>
						<p class="mt-0.5 text-[11px] text-zinc-600">{item.time}</p>
					</div>
					<button class="rounded p-1 text-zinc-600 transition-colors hover:text-white" aria-label="Dismiss" onclick={() => remove(item.id)}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5" aria-hidden="true"><use href="#pr-icon-x"></use></svg>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="rounded-xl border border-dashed border-white/10 py-16 text-center text-sm text-zinc-500">Nothing here.</p>
	{/if}
</div>
