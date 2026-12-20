<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import Player from '$lib/components/Player.svelte';
	import { needsSeek, positionAt, type Playback } from '$lib/room-sync';

	const data = $derived(page.data as any);
	const room = $derived(data.room ?? {});
	const slug = $derived(room.slug ?? '');

	let player = $state<Player | null>(null);
	// Seeded from the server load, then owned by the poll: untrack says so out loud.
	let members = $state<any[]>(untrack(() => data.members ?? []));
	let playback = $state<Playback>(
		untrack(() => data.playback ?? { position: 0, playing: false, updated_at: null })
	);
	let canControl = $state(untrack(() => Boolean(data.can_control)));
	let isHost = $state(untrack(() => Boolean(data.is_host)));
	let signedIn = $derived(Boolean(page.data?.session?.user ?? page.data?.user));
	let messages = $state<any[]>([]);
	let text = $state('');
	let syncNote = $state('');
	let pollTimer: ReturnType<typeof setInterval> | null = null;
	let publishTimer: ReturnType<typeof setInterval> | null = null;
	let chatSince = 0;
	let lastPublished = { position: -1, playing: false };

	async function refreshState() {
		if (!slug) return;
		const res = await fetch(`/api/v1/watch2gether/rooms/${slug}/state`).catch(() => null);
		if (!res?.ok) return;
		const body = await res.json().catch(() => null);
		if (!body?.success) return;
		members = body.members ?? [];
		playback = body.playback ?? playback;
		canControl = Boolean(body.can_control);
		if (!isHost) followRoom();
	}

	async function refreshChat() {
		if (!slug) return;
		const res = await fetch(
			`/api/v1/watch2gether/rooms/${slug}/chat${chatSince ? `?since=${chatSince}` : ''}`
		).catch(() => null);
		if (!res?.ok) return;
		const body = await res.json().catch(() => null);
		if (!body?.success) return;
		if (body.messages?.length) {
			messages = [...messages, ...body.messages].slice(-200);
			chatSince = Date.parse(body.messages[body.messages.length - 1].at) || chatSince;
		}
	}

	/** Everyone but the host is moved to wherever the room says playback is. */
	function followRoom() {
		if (!player) return;
		const expected = positionAt(playback);
		if (playback.playing && !player.isPlaying()) player.play();
		if (!playback.playing && player.isPlaying()) player.pause();
		if (needsSeek(player.currentTime(), playback)) {
			const missed = Math.abs(player.currentTime() - expected);
			player.seekTo(expected);
			syncNote = `Jumped ${missed.toFixed(1)}s to stay with the host`;
			setTimeout(() => (syncNote = ''), 4000);
		}
	}

	/** The host publishes what the room should be watching, on a heartbeat. */
	async function publish(force = false) {
		if (!player || !canControl || !slug) return;
		const position = Math.round(player.currentTime() * 10) / 10;
		const playing = player.isPlaying();
		if (
			!force &&
			Math.abs(position - lastPublished.position) < 0.25 &&
			playing === lastPublished.playing
		)
			return;
		lastPublished = { position, playing };
		await fetch(`/api/v1/watch2gether/rooms/${slug}/playback`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ position, playing })
		}).catch(() => null);
	}

	async function send() {
		const body = text.trim();
		if (!body) return;
		text = '';
		const res = await fetch(`/api/v1/watch2gether/rooms/${slug}/chat`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ body })
		}).catch(() => null);
		if (res?.ok) refreshChat();
	}

	function rejoin() {
		if (!player) return;
		player.seekTo(positionAt(playback));
		if (playback.playing) player.play();
	}

	onMount(() => {
		if (signedIn) {
			fetch(`/api/v1/watch2gether/rooms/${slug}/join`, { method: 'POST' }).catch(() => null);
		}
		refreshChat();
		pollTimer = setInterval(() => {
			refreshState();
			refreshChat();
		}, 3000);
		publishTimer = setInterval(() => publish(), 4000);
	});

	onDestroy(() => {
		if (pollTimer) clearInterval(pollTimer);
		if (publishTimer) clearInterval(publishTimer);
		if (signedIn)
			fetch(`/api/v1/watch2gether/rooms/${slug}/leave`, { method: 'POST' }).catch(() => null);
	});
</script>

<svelte:head>
	<title>{room.name ?? 'Watch party'} — Re:ANIME</title>
	<meta
		name="description"
		content={`Watch ${room.name ?? 'anime'} together with ${
			members.length || 1
		} other member${members.length === 1 ? '' : 's'} in a synced room.`}
	/>
</svelte:head>

<div
	class="mx-auto grid max-w-[1600px] grid-cols-1 gap-4 px-4 pt-16 pb-10 lg:grid-cols-[1fr_320px]"
>
	<div>
		<div class="mb-2 flex flex-wrap items-center gap-2">
			<span
				class="rounded border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-black tracking-widest text-primary uppercase"
				>{playback.playing ? 'Live' : 'Paused'}</span
			>
			<h1 class="text-lg font-bold text-white">{room.name ?? 'Watch party'}</h1>
			<span class="text-xs text-zinc-500">
				{members.length || room.members || 1} watching{#if data.host?.username}&nbsp;· host
					<span class="text-zinc-300">{data.host.username}</span>{/if}
			</span>
			<div class="ml-auto flex items-center gap-2">
				{#if !isHost}
					<button
						class="rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:border-primary/40 hover:text-white"
						onclick={rejoin}>Sync to host</button
					>
				{/if}
				<button
					class="rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white"
					onclick={() => navigator.clipboard?.writeText(location.href)}>Copy link</button
				>
			</div>
		</div>

		<Player
			bind:this={player}
			src="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
			title={room.name ?? 'Watch party'}
			startAt={positionAt(playback)}
		/>

		<p class="mt-2 text-xs text-zinc-500">
			{#if canControl}
				You are driving this room. Everyone else follows your play, pause and seek.
			{:else}
				Playback follows the host. If you fall behind, press sync to rejoin.
			{/if}
			{#if syncNote}<span class="ml-1 text-primary">{syncNote}</span>{/if}
		</p>
	</div>

	<aside class="flex h-[70vh] flex-col rounded-xl border border-white/5 bg-[#0a0a0a]">
		<div class="flex items-center gap-2 border-b border-white/5 px-3 py-2">
			<h2 class="text-xs font-bold tracking-widest text-zinc-400 uppercase">In the room</h2>
			<div class="ml-auto flex -space-x-2">
				{#each members.slice(0, 5) as member, __key (member.id + ':' + __key)}
					<img
						src={member.pfp || '/rover.jpg'}
						alt={member.username}
						title={member.username}
						class="size-6 rounded-full border border-black object-cover"
					/>
				{/each}
			</div>
		</div>
		<h2
			class="border-b border-white/5 px-3 py-2 text-xs font-bold tracking-widest text-zinc-400 uppercase"
		>
			Party chat
		</h2>
		<div class="flex-1 space-y-2 overflow-y-auto p-3">
			{#each messages as message, __key (message.id + ':' + __key)}
				<div class="text-sm">
					<span class="text-xs font-bold text-zinc-300">{message.username}</span>
					<span class="ml-1 text-zinc-200">{message.body}</span>
				</div>
			{:else}
				<p class="py-8 text-center text-xs text-zinc-500">
					{signedIn ? 'Say something.' : 'Sign in to join the chat.'}
				</p>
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
				placeholder={signedIn ? 'Message…' : 'Sign in to chat'}
				disabled={!signedIn}
				class="flex-1 rounded border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-white outline-none focus:border-primary/60 disabled:opacity-50"
			/>
			<button
				type="submit"
				disabled={!signedIn}
				class="rounded bg-primary px-3 text-[11px] font-bold text-black disabled:opacity-50"
				>Send</button
			>
		</form>
	</aside>
</div>
