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

	const RULES: [string, string][] = [
		['No slurs or hate.', 'Never attack anyone for their race, religion, sexuality, gender or disability.'],
		[
			'No religion arguments.',
			'This is an anime chat. Attacking or preaching a faith, arguing which one is true or telling people where they will end up all get removed. Greetings and your own beliefs are fine.'
		],
		['No threats.', 'Never tell anyone to hurt or kill themselves.'],
		['No sexual content.', 'Nothing explicit, nothing sexual aimed at another person, and nothing sexual involving minors.'],
		[
			'Keep contact on the site.',
			'Do not share or ask for Instagram, Snapchat, Discord tags or phone numbers. Adding friends here is fine.'
		],
		['Respect privacy.', 'Do not ask people their age, where they live or other personal details.'],
		['No spam.', 'No flooding, repeated messages or ads for other sites.'],
		['No targeted insults.', 'Banter is fine. Going after a specific person is not.']
	];

	let messages = $state<ChatMessage[]>([]);
	let online = $state(0);
	let rulesOpen = $state(false);
	let draft = $state('');
	let scroller: HTMLDivElement | undefined = $state();
	const open = $derived(ui.chatOpen);
	const last = $derived(messages[messages.length - 1]);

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
		if (open) document.body.classList.add('gc-open');
		else document.body.classList.remove('gc-open');
	});

	$effect(() => {
		if (scroller && open) scroller.scrollTop = scroller.scrollHeight;
	});

	async function submit() {
		const text = draft.trim();
		if (!text) return;
		draft = '';
		await post('/api/v1/chat/send', { text }).catch(() => {});
	}

	function timeOf(at: number) {
		return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	}

	function toggle(next: boolean) {
		ui.chatOpen = next;
		ui.persist();
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && rulesOpen && (rulesOpen = false)} />

<div class="gc-root c-87anbi" data-ad-free data-doskip="1" style="--gc-vh: 100dvh">
	<div class="gc-bar c-87anbi">
		<button class="gc-live c-87anbi" title="Open global chat" onclick={() => toggle(true)}>
			<span class="gc-sr c-87anbi">Open global chat.</span>
			<span class="gc-dot c-87anbi is-live"></span>
			{#if last}
				<span class="gc-slot c-87anbi">
					<span class="gc-who-preview c-87anbi" style="--gc-who: {last.color};">{last.name}</span>
					<span class="gc-say c-87anbi">{last.text}</span>
				</span>
			{/if}
			<span class="gc-meta c-87anbi"><b class="c-87anbi">{(online || 0).toLocaleString()}</b> here</span>
		</button>
	</div>

	<div class="gc-floor c-87anbi" class:is-open={open}>
		<div class="gc-matte c-87anbi" aria-hidden="true"></div>
		<div class="gc-frame c-87anbi" aria-hidden="true"></div>

		<div class="gc-top c-87anbi">
			<div class="gc-head c-87anbi">
				<span class="gc-label c-87anbi">Global</span>
				<span class="gc-here c-87anbi"><b class="c-87anbi">{(online || 0).toLocaleString()}</b> here</span>
				<span class="gc-tools c-87anbi">
					<button class="gc-btn c-87anbi" aria-label="Chat rules" title="Chat rules" onclick={() => (rulesOpen = true)}>
						<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="c-87anbi"><path d="M8 1.8 13 3.6v3.9c0 3.1-2.1 5.6-5 6.7-2.9-1.1-5-3.6-5-6.7V3.6z" class="c-87anbi"></path><path d="M5.8 8 7.3 9.5l2.9-3" class="c-87anbi"></path></svg>
					</button>
					<button class="gc-btn c-87anbi" aria-label="Close chat" title="Close" onclick={() => toggle(false)}>
						<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" class="c-87anbi"><path d="M4 4l8 8M12 4l-8 8" class="c-87anbi"></path></svg>
					</button>
				</span>
			</div>
		</div>

		<div class="gc-inner c-87anbi">
			<div class="gc-main c-87anbi">
				<div class="gc-log c-87anbi" bind:this={scroller}>
					{#each messages as m (m.id)}
						<div class="gc-msg c-87anbi">
							<div class="gc-av c-87anbi">
								<span class="gc-av-fb c-87anbi">{(m.name || '?').slice(0, 1).toUpperCase()}</span>
							</div>
							<div class="gc-msg-body c-87anbi">
								<div class="gc-who c-87anbi">
									<span class="gc-name c-87anbi" style="color:{m.color}">{m.name}</span>
									<span class="gc-meta c-87anbi">{timeOf(m.at)}</span>
								</div>
								<p class="gc-text c-87anbi">{m.text}</p>
							</div>
						</div>
					{:else}
						<p class="gc-idle c-87anbi">Connecting to the room…</p>
					{/each}
				</div>

				<div class="gc-compose c-87anbi">
					<div class="gc-av gc-av-me c-87anbi">
						<span class="gc-av-fb gc-av-fb-me c-87anbi">{(user?.username ?? '?').slice(0, 1).toUpperCase()}</span>
					</div>
					<div class="gc-field c-87anbi">
						<div class="gc-edit c-87anbi">
							<div class="gc-mirror c-87anbi" aria-hidden="true">{draft || ' '}</div>
							<textarea
								rows="1"
								enterkeyhint="send"
								placeholder="Say something to the room…"
								aria-label="Message"
								maxlength="400"
								class="c-87anbi"
								bind:value={draft}
								onkeydown={(e) => {
									if (e.key === 'Enter' && !e.shiftKey) {
										e.preventDefault();
										submit();
									}
								}}
							></textarea>
						</div>
						<button class="gc-send c-87anbi" disabled={!draft.trim()} aria-label="Send" onclick={submit}>
							<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="c-87anbi"><path d="M8 13V3.5M3.5 8L8 3.5 12.5 8" class="c-87anbi"></path></svg>
						</button>
					</div>
				</div>
			</div>
		</div>

		<div class="gc-rules c-87anbi" class:is-open={rulesOpen}>
			<div class="gc-rules-catch c-87anbi" role="presentation" onclick={() => (rulesOpen = false)}></div>
			<section class="gc-rules-panel c-87anbi" role="dialog" aria-modal="true" aria-labelledby="gc-rules-title" aria-hidden={!rulesOpen}>
				<header class="gc-rules-h c-87anbi">
					<span id="gc-rules-title" class="c-87anbi">Chat rules</span>
					<button class="gc-btn c-87anbi" aria-label="Close rules" title="Close" onclick={() => (rulesOpen = false)}>
						<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" class="c-87anbi"><path d="M4 4l8 8M12 4l-8 8" class="c-87anbi"></path></svg>
					</button>
				</header>
				<div class="gc-rules-body c-87anbi">
					<p class="gc-rules-lead c-87anbi">This room is open to everyone, younger viewers included. Keep it friendly.</p>
					<ol class="gc-rules-list c-87anbi">
						{#each RULES as [title, body]}
							<li class="c-87anbi"><b class="c-87anbi">{title}</b> {body}</li>
						{/each}
					</ol>
					<p class="gc-rules-ladder c-87anbi">
						The automod removes messages that break these and warns you in the chat. Keep breaking them and it times you out. Moderators can still time you out or ban you.
					</p>
				</div>
				<footer class="gc-rules-f c-87anbi">
					<a class="gc-rules-more c-87anbi" href="/guidelines">Full guidelines</a>
					<button class="gc-rules-ok c-87anbi" type="button" onclick={() => (rulesOpen = false)}>I agree</button>
				</footer>
			</section>
		</div>
	</div>
</div>
