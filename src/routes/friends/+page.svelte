<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let friends = $state<any[]>(data.friends ?? []);
	let requests = $state<any[]>(data.requests ?? []);
	let query = $state('');
	let tab = $state<'all' | 'online' | 'requests'>('all');

	const visible = $derived(
		friends.filter((f) => (tab === 'online' ? f.online : true) && f.username.toLowerCase().includes(query.toLowerCase()))
	);

	async function accept(username: string) {
		requests = requests.filter((r) => r.username !== username);
		toasts.push('Friends', `${username} added.`, 'success');
		await post('/api/v1/friends/add', { username }).catch(() => {});
	}

	async function add() {
		if (!query.trim()) return;
		try {
			await post('/api/v1/friends/add', { username: query.trim() });
			toasts.push('Friend request', `Sent to ${query.trim()}.`, 'success');
		} catch {
			toasts.push('Friends', 'No user with that name.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Friends — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<header class="mb-6">
		<h1 class="text-2xl font-black text-white">Friends</h1>
		<p class="mt-1 text-sm text-zinc-500">{friends.length} friends · {friends.filter((f) => f.online).length} online</p>
	</header>

	<div class="mb-4 flex gap-2">
		<input
			bind:value={query}
			placeholder="Search or add by username"
			class="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
		/>
		<button class="rounded-lg bg-primary px-4 text-xs font-bold text-black" onclick={add}>Add</button>
	</div>

	<div class="mb-4 flex items-center gap-1 text-xs font-semibold">
		{#each [['all', 'All'], ['online', 'Online'], ['requests', `Requests${requests.length ? ` (${requests.length})` : ''}`]] as [key, label]}
			<button class="rounded px-2.5 py-1 {tab === key ? 'bg-white/10 text-primary' : 'text-zinc-500 hover:text-white'}" onclick={() => (tab = key as any)}>{label}</button>
		{/each}
	</div>

	{#if tab === 'requests'}
		<ul class="space-y-2">
			{#each requests as r (r.username)}
				<li class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
					<img src={r.pfp || '/placeholder.svg'} alt="" class="size-9 rounded-full bg-zinc-800 object-cover" />
					<div class="flex-1"><p class="text-sm font-semibold text-zinc-200">{r.username}</p><p class="text-[11px] text-zinc-500">wants to be friends</p></div>
					<button class="rounded bg-primary px-3 py-1 text-xs font-bold text-black" onclick={() => accept(r.username)}>Accept</button>
				</li>
			{:else}
				<li class="py-16 text-center text-sm text-zinc-500">No pending requests.</li>
			{/each}
		</ul>
	{:else}
		<ul class="grid gap-2 sm:grid-cols-2">
			{#each visible as friend (friend.username)}
				<li class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
					<div class="relative">
						<img src={friend.pfp || '/placeholder.svg'} alt="" class="size-9 rounded-full bg-zinc-800 object-cover" />
						{#if friend.online}
							<span class="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[#0a0a0a] bg-primary"></span>
						{/if}
					</div>
					<div class="min-w-0 flex-1">
						<a href="/profile/{friend.username}" class="block truncate text-sm font-semibold text-zinc-200 hover:text-primary">{friend.username}</a>
						<p class="truncate text-[11px] text-zinc-500">{friend.online ? friend.activity ?? 'Online' : 'Offline'}</p>
					</div>
					<a href="/messages?to={friend.username}" class="rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white">Message</a>
				</li>
			{:else}
				<li class="col-span-2 py-16 text-center text-sm text-zinc-500">No friends match.</li>
			{/each}
		</ul>
	{/if}
</div>
