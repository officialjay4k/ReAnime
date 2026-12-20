<script lang="ts">
	import { page } from '$app/state';
	import Player from '$lib/components/Player.svelte';

	const data = $derived(page.data as any);
	const room = $derived(data.room ?? data);
	const memberCount = $derived(
		typeof room.members === 'number' ? room.members : (room.members_list ?? []).length
	);
	let chat = $state<any[]>([]);
	$effect(() => {
		chat = room.chat ?? [];
	});
	let text = $state('');

	function send() {
		if (!text.trim()) return;
		chat = [
			...chat,
			{ id: `local-${Date.now()}`, author: 'you', body: text.trim(), time: 'now', mine: true }
		];
		text = '';
	}
</script>

<svelte:head>
	<title>{room.name ?? 'Watch party'} — ReAnime</title>
</svelte:head>

<div class="grid grid-cols-1 gap-4 px-4 pt-16 pb-10 lg:grid-cols-[1fr_300px]">
	<div>
		<div class="mb-2 flex flex-wrap items-center gap-2">
			<span
				class="rounded border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-black tracking-widest text-primary uppercase"
				>Live</span
			>
			<h1 class="text-lg font-bold text-white">{room.name ?? 'Watch party'}</h1>
			<span class="text-xs text-zinc-500">{memberCount} watching</span>
			<button
				class="ml-auto rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white"
				onclick={() => navigator.clipboard?.writeText(location.href)}>Copy link</button
			>
		</div>

		<Player
			src="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
			title={room.name ?? 'Watch party'}
		/>

		<p class="mt-2 text-xs text-zinc-500">
			Playback follows the host. If you fall behind, press sync to rejoin.
		</p>
	</div>

	<aside class="flex h-[70vh] flex-col rounded-xl border border-white/5 bg-[#0a0a0a]">
		<h2
			class="border-b border-white/5 px-3 py-2 text-xs font-bold tracking-widest text-zinc-400 uppercase"
		>
			Party chat
		</h2>
		<div class="flex-1 space-y-2 overflow-y-auto p-3">
			{#each chat as message (message.id)}
				<div class="text-sm">
					<span class="text-xs font-bold {message.mine ? 'text-primary' : 'text-zinc-300'}"
						>{message.author}</span
					>
					<span class="ml-1 text-zinc-200">{message.body}</span>
				</div>
			{:else}
				<p class="py-8 text-center text-xs text-zinc-500">Say something.</p>
			{/each}
		</div>
		<form
			class="flex gap-2 border-t border-white/5 p-2"
			onsubmit={(e) => {
				e.preventDefault();
				send();
			}}
		>
			<input
				bind:value={text}
				placeholder="Message…"
				class="flex-1 rounded border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white outline-none focus:border-primary/60"
			/>
			<button type="submit" class="rounded bg-primary px-3 text-[11px] font-bold text-black"
				>Send</button
			>
		</form>
	</aside>
</div>
