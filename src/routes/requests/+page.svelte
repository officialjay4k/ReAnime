<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let title = $state('');
	let note = $state('');
	let filter = $state<'all' | 'open' | 'fulfilled'>('all');

	const rows = $derived((data.requests?.requests ?? []).filter((r: any) => (filter === 'all' ? true : r.status === filter)));

	async function submit() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to request an anime.', 'error');
		if (!title.trim()) return;
		try {
			await post('/api/v1/requests', { title, note });
			title = '';
			note = '';
			toasts.push('Request', 'Added to the queue.', 'success');
		} catch {
			toasts.push('Request', 'Could not submit that.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Anime Requests — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<h1 class="text-2xl font-black text-white">Anime Requests</h1>
	<p class="mt-1 text-sm text-zinc-500">Ask for a show and vote on what gets added next</p>

	<div class="mt-5 space-y-2 rounded-xl border border-white/5 bg-white/[0.02] p-4">
		<input bind:value={title} placeholder="Anime title" class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60" />
		<textarea bind:value={note} rows="2" placeholder="Why should we add it? (optional)" class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"></textarea>
		<div class="flex justify-end">
			<button class="rounded-lg bg-primary px-4 py-1.5 text-xs font-bold text-black disabled:opacity-40" disabled={!title.trim()} onclick={submit}>Submit request</button>
		</div>
	</div>

	<div class="mt-5 mb-3 flex items-center gap-1 text-xs font-semibold">
		{#each ['all', 'open', 'fulfilled'] as name}
			<button class="rounded px-2.5 py-1 capitalize {filter === name ? 'bg-white/10 text-primary' : 'text-zinc-500 hover:text-white'}" onclick={() => (filter = name as any)}>{name}</button>
		{/each}
	</div>

	<ul class="space-y-2">
		{#each rows as request (request.id)}
			<li class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
				<div class="flex w-8 shrink-0 flex-col items-center text-[11px] font-bold text-zinc-500">
					<span class="text-primary">▲</span>{request.votes ?? 0}
				</div>
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-semibold text-zinc-200">{request.title}</p>
					<p class="truncate text-[11px] text-zinc-500">{request.note || `requested by ${request.author ?? 'anon'}`}</p>
				</div>
				<span class="rounded border px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase {request.status === 'fulfilled'
					? 'border-primary/40 text-primary'
					: 'border-white/10 text-zinc-500'}">{request.status ?? 'open'}</span>
			</li>
		{:else}
			<li class="py-12 text-center text-sm text-zinc-500">No requests in this view.</li>
		{/each}
	</ul>
</div>
