<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let creating = $state(false);
	let name = $state('');

	async function createRoom() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to host a room.', 'error');
		try {
			const res = await post<{ room: any }>('/api/v1/watch2gether/create', { name: name || `${session.user.username}'s room` });
			location.href = `/watch2gether/${res.room?.slug ?? res.room?.id}`;
		} catch {
			toasts.push('Room', 'Could not create that room.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Watch2Gether — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-5xl px-4 pt-20 pb-10">
	<header class="mb-6 flex items-end justify-between">
		<div>
			<h1 class="text-3xl font-black tracking-tight text-white">Watch2Gether</h1>
			<p class="mt-1 text-sm text-zinc-500">Watch together, stay in sync</p>
		</div>
		<button class="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black hover:brightness-110" onclick={() => (creating = !creating)}>
			{creating ? 'Cancel' : 'Create room'}
		</button>
	</header>

	{#if creating}
		<div class="mb-6 flex gap-2 rounded-xl border border-white/10 bg-[#0a0a0a] p-3">
			<input bind:value={name} placeholder="Room name" class="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60" />
			<button class="rounded bg-primary px-4 text-xs font-bold text-black" onclick={createRoom}>Create</button>
		</div>
	{/if}

	{#if (data.rooms ?? []).length}
		<ul class="grid gap-3 sm:grid-cols-2">
			{#each data.rooms as room (room.id)}
				<li>
					<a href="/watch2gether/{room.slug ?? room.id}" class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-4 transition-colors hover:border-white/15">
						<div class="grid size-10 place-items-center rounded-lg bg-primary/15 text-primary">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><use href="#pr-icon-users"></use></svg>
						</div>
						<div class="min-w-0 flex-1">
							<h2 class="truncate text-sm font-bold text-white">{room.name}</h2>
							<p class="text-[11px] text-zinc-500">{room.host} · {room.members ?? 0} watching · {room.episode ?? 'episode 1'}</p>
						</div>
						<span class="rounded border border-primary/40 px-2 py-0.5 text-[10px] font-bold tracking-widest text-primary uppercase">{room.status ?? 'live'}</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="rounded-xl border border-dashed border-white/10 py-16 text-center text-sm text-zinc-500">No rooms open right now. Create the first one.</p>
	{/if}
</div>
