<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { post } from '$lib/api';

	const data = $derived(page.data as any);
	let messages = $state<any[]>(data.thread?.messages ?? []);
	let text = $state('');
	let peer = $state<string | null>(data.peer ?? null);
	let peerField = $state('');

	// The thread is replaced by the loader whenever the peer changes, so the
	// local copy is re-seeded on navigation rather than merged.
	$effect(() => {
		messages = data.thread?.messages ?? [];
		peer = data.peer ?? null;
	});

	async function send() {
		if (!text.trim() || !peer) return;
		const body = text.trim();
		text = '';
		messages = [...messages, { id: `local-${Date.now()}`, body, mine: true, time: 'now' }];
		try {
			await post('/api/v1/messages/send', { to: peer, body });
		} catch {
			messages = messages.filter((m) => !String(m.id).startsWith('local-'));
		}
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Messages — CloudHub</title>
</svelte:head>

<div class="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-4 pt-20 pb-10 md:grid-cols-[260px_1fr]">
	<aside class="rounded-xl border border-white/5 bg-white/[0.02] p-2">
		<h1 class="px-2 py-2 text-sm font-bold text-white">Messages</h1>
		<ul class="space-y-0.5">
			{#each data.conversations ?? [] as conv, __key (conv.username + ':' + __key)}
				<li>
					<button
						class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors {peer ===
						conv.username
							? 'bg-white/10'
							: 'hover:bg-white/5'}"
						onclick={() =>
							goto(`/profile/messages?to=${encodeURIComponent(conv.username)}`, { invalidateAll: true })}
					>
						<img
							src={conv.pfp || '/rover.jpg'}
							alt=""
							class="size-8 rounded-full bg-zinc-800 object-cover"
						/>
						<div class="min-w-0 flex-1">
							<p class="truncate text-xs font-semibold text-zinc-200">{conv.username}</p>
							<p class="truncate text-[11px] text-zinc-400">{conv.last ?? ''}</p>
						</div>
						{#if conv.unread}<span
								class="rounded-full bg-primary px-1.5 text-[10px] font-bold text-black"
								>{conv.unread}</span
							>{/if}
					</button>
				</li>
			{:else}
				<li class="px-2 py-6 text-center text-xs text-zinc-500">No conversations yet.</li>
			{/each}
		</ul>
	</aside>

	<section class="flex min-h-[60vh] flex-col rounded-xl border border-white/5 bg-[#0a0a0a]">
		{#if peer}
			<header class="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
				<img
					src={data.thread?.peer?.pfp ||
						data.conversations.find((c: any) => c.username === peer)?.pfp ||
						'/rover.jpg'}
					alt=""
					class="size-7 rounded-full bg-zinc-800 object-cover"
				/>
				<span class="text-sm font-semibold text-white">{peer}</span>
			</header>

			<div class="flex-1 space-y-2 overflow-y-auto p-4">
				{#each messages as message, __key (message.id + ':' + __key)}
					<div class="flex {message.mine ? 'justify-end' : 'justify-start'}">
						<div
							class="max-w-[75%] rounded-2xl px-3 py-1.5 text-sm {message.mine
								? 'bg-primary text-black'
								: 'bg-white/5 text-zinc-200'}"
						>
							<p class="whitespace-pre-line">{message.body}</p>
							<p class="mt-0.5 text-right text-[10px] opacity-60" title={message.time}>
								{message.clock ?? message.time}
							</p>
						</div>
					</div>
				{:else}
					<p class="py-10 text-center text-xs text-zinc-500">No messages yet. Say hi.</p>
				{/each}
			</div>

			<form
				class="flex gap-2 border-t border-white/5 p-3"
				onsubmit={(e) => {
					e.preventDefault();
					void send();
				}}
			>
				<input
					bind:value={text}
					placeholder="Write a message…"
					class="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
				/>
				<button
					class="shrink-0 rounded-lg bg-primary px-4 text-xs font-bold text-black disabled:opacity-40"
					disabled={!text.trim()}>Send</button
				>
			</form>
		{:else}
			<div class="grid flex-1 place-items-center p-6">
				<form
					class="w-full max-w-xs space-y-2 text-center"
					onsubmit={(e) => {
						e.preventDefault();
						const name = peerField.trim().replace(/^@/, '');
						if (name) goto(`/profile/messages?to=${encodeURIComponent(name)}`, { invalidateAll: true });
					}}
				>
					<p class="text-sm text-zinc-500">Pick a conversation, or start one.</p>
					<input
						bind:value={peerField}
						placeholder="Username"
						aria-label="Start a conversation with"
						class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-center text-sm text-white outline-none"
					/>
					<button
						class="w-full rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black disabled:opacity-40"
						disabled={!peerField.trim()}
					>
						Open conversation
					</button>
				</form>
			</div>
		{/if}
	</section>
</div>
