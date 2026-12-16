<script lang="ts">
	import { ui } from '$lib/stores/app.svelte';
	import { post } from '$lib/api';

	let { user }: { user: any } = $props();

	interface ChatMessage {
		id: string;
		name: string;
		username: string;
		color: string;
		text: string;
		at: number;
	}

	let messages = $state<ChatMessage[]>([]);
	let online = $state(0);
	let rulesOpen = $state(false);
	let draft = $state('');
	let scroller: HTMLDivElement | undefined = $state();
	let reactions = $state(['👍', '❤️', '😂', '😮', '😭', '🔥']);

	$effect(() => {
		const es = new EventSource('/api/v1/chat/stream');
		es.addEventListener('batch', (event) => {
			const data = JSON.parse((event as MessageEvent).data);
			if (Array.isArray(data.messages)) messages = [...messages, ...data.messages].slice(-200);
			if (typeof data.online === 'number') online = data.online;
		});
		es.addEventListener('online', (event) => {
			online = Number((event as MessageEvent).data);
		});
		es.onerror = () => es.close();
		return () => es.close();
	});

	$effect(() => {
		if (scroller) scroller.scrollTop = scroller.scrollHeight;
	});

	async function send(e: SubmitEvent) {
		e.preventDefault();
		const text = draft.trim();
		if (!text) return;
		draft = '';
		await post('/api/v1/chat/send', { text }).catch(() => {});
	}

	async function react(emoji: string) {
		await post('/api/v1/chat/react', { emoji }).catch(() => {});
	}

	function timeOf(at: number) {
		return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	}
</script>

{#if ui.chatOpen}
	<aside class="gc c-87anbi" aria-label="Global chat">
		<header class="gc-head c-87anbi">
			<span class="gc-live c-87anbi"><span class="gc-dot c-87anbi"></span> Live chat</span>
			<span class="ml-auto text-[11px] text-zinc-500">{online.toLocaleString()} online</span>
			<button class="gc-icon c-87anbi" aria-label="Chat rules" onclick={() => (rulesOpen = !rulesOpen)}>?</button>
			<button class="gc-icon c-87anbi" aria-label="Close chat" onclick={() => { ui.chatOpen = false; ui.persist(); }}>×</button>
		</header>

		<div class="gc-body c-87anbi" bind:this={scroller}>
			{#each messages as m (m.id)}
				<div class="gc-msg c-87anbi">
					<span class="gc-name c-87anbi" style="color:{m.color}">{m.name}</span>
					<span class="gc-time c-87anbi">{timeOf(m.at)}</span>
					<p class="gc-text c-87anbi">{m.text}</p>
				</div>
			{:else}
				<p class="p-4 text-xs text-zinc-500">Connecting to chat…</p>
			{/each}
		</div>

		<div class="gc-reactions c-87anbi" aria-label="Your six reactions">
			{#each reactions as emoji, i}
				<button class="gc-react c-87anbi" aria-label="Slot {i + 1}: {emoji}" onclick={() => react(emoji)}>{emoji}</button>
			{/each}
		</div>

		<form class="gc-form c-87anbi" onsubmit={send}>
			<input
				bind:value={draft}
				class="gc-input c-87anbi"
				placeholder="Message #{user.username}"
				aria-label="Message"
				autocomplete="off"
				maxlength="400"
			/>
			<button class="gc-send c-87anbi" type="submit" aria-label="Send">Send</button>
		</form>

		{#if rulesOpen}
			<div class="gc-rules c-87anbi">
				<div class="mb-2 flex items-center justify-between">
					<span class="text-sm font-semibold text-white">Chat rules</span>
					<button class="gc-icon c-87anbi" aria-label="Close rules" onclick={() => (rulesOpen = false)}>×</button>
				</div>
				<ul class="list-disc space-y-1 pl-4 text-xs text-zinc-400">
					<li>Be respectful. No slurs, no harassment.</li>
					<li>Use ||double pipes|| for spoilers.</li>
					<li>No links to other streaming sites.</li>
					<li>English in main chat, keep it readable.</li>
					<li>Mods can time you out; appeals go to Support.</li>
				</ul>
			</div>
		{/if}
	</aside>
{:else}
	<button class="gc-open c-87anbi" aria-label="Expand chat" onclick={() => { ui.chatOpen = true; ui.persist(); }}>
		Chat
	</button>
{/if}
