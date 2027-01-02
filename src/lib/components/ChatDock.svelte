<script lang="ts">
	import { FRAME_ART } from '$lib/cosmetics';
	import { etHour } from '$lib/time';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import { ui } from '$lib/stores/app.svelte';
	import { post } from '$lib/api';
	import { arrivedIds } from '$lib/chat-flash';
	import { toasts } from '$lib/stores/app.svelte';

	let { user }: { user: any } = $props();

	interface ChatMessage {
		id: string;
		name: string;
		username: string;
		color: string;
		text: string;
		at: number;
		avatar?: string;
		frame?: string;
		rn_class?: string;
		rn_delay?: string;
		effect?: string;
	}

	const RULES: [string, string][] = [
		[
			'No slurs or hate.',
			'Never attack anyone for their race, religion, sexuality, gender or disability.'
		],
		[
			'No religion arguments.',
			'This is an anime chat. Attacking or preaching a faith, arguing which one is true or telling people where they will end up all get removed. Greetings and your own beliefs are fine.'
		],
		['No threats.', 'Never tell anyone to hurt or kill themselves.'],
		[
			'No sexual content.',
			'Nothing explicit, nothing sexual aimed at another person, and nothing sexual involving minors.'
		],
		[
			'Keep contact on the site.',
			'Do not share or ask for Instagram, Snapchat, Discord tags or phone numbers. Adding friends here is fine.'
		],
		['Respect privacy.', 'Do not ask people their age, where they live or other personal details.'],
		['No spam.', 'No flooding, repeated messages or ads for other sites.'],
		['No targeted insults.', 'Banter is fine. Going after a specific person is not.']
	];

	let messages = $state<ChatMessage[]>([]);
	let settled = $state(false);
	let online = $state(0);
	let rulesOpen = $state(false);
	let flashIds = $state<string[]>([]);
	let draft = $state('');
	let pollNow: (() => Promise<void>) | null = null;
	/** Ids sent from this dock, shown instantly until the poll catches up. */
	const optimistic = new Set<string>();
	let scroller: HTMLDivElement | undefined = $state();
	const open = $derived(ui.chatOpen);
	const last = $derived(messages[messages.length - 1]);

	let tall = $state(false);
	// The reference mounts the side column only from 1280px and the compact radio
	// strip only below 768px, so both are render-time choices rather than CSS hides.
	let wide = $state(true);
	let mini = $state(false);

	$effect(() => {
		const side = matchMedia('(min-width: 1280px)');
		const strip = matchMedia('(max-width: 767px)');
		const sync = () => {
			wide = side.matches;
			mini = strip.matches;
		};
		sync();
		side.addEventListener('change', sync);
		strip.addEventListener('change', sync);
		return () => {
			side.removeEventListener('change', sync);
			strip.removeEventListener('change', sync);
		};
	});

	$effect(() => {
		if (typeof EventSource === 'undefined') return;
		const source = new EventSource('/api/v1/chat/stream');
		const onBatch = (event: MessageEvent) => {
			try {
				const data = JSON.parse(event.data);
				if (Array.isArray(data.messages) && data.messages.length) {
					const incoming = data.messages as typeof messages;
					if (incoming.length > 1) messages = incoming.slice(-200);
					else {
						const known = new Set(messages.map((m) => m.id));
						const fresh = incoming.filter((m) => !known.has(m.id));
						if (fresh.length) {
							messages = [...messages, ...fresh].slice(-200);
							flashIds = fresh.map((m) => m.id);
							setTimeout(() => (flashIds = []), 1500);
						}
					}
				}
				if (typeof data.online === 'number') online = data.online;
			} catch {}
		};
		source.addEventListener('batch', onBatch);
		return () => source.close();
	});

	$effect(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		const tick = async () => {
			try {
				const res = await fetch('/api/v1/chat/messages', {
					headers: { accept: 'application/json' }
				});
				if (res.ok) {
					const data = await res.json();
					if (Array.isArray(data.messages)) {
						const fetched = data.messages.slice(-200);
						const fetchedIds = new Set(fetched.map((m: ChatMessage) => m.id));
						const keep = messages.filter(
							(m) =>
								optimistic.has(m.id) && !fetchedIds.has(m.id) && Date.now() - (m.at ?? 0) < 15_000
						);
						for (const id of [...optimistic]) if (fetchedIds.has(id)) optimistic.delete(id);
						const next = [...fetched, ...keep]
							.sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || (a.seq ?? 0) - (b.seq ?? 0))
							.slice(-200);
						const fresh = arrivedIds(
							messages.map((m) => m.id),
							next
						);
						messages = next;
						if (fresh.length) {
							flashIds = fresh;
							setTimeout(() => (flashIds = []), 1500);
						}
					}
					if (typeof data.online === 'number') online = data.online;
				}
			} catch {
				/* offline, retry on the next tick */
			} finally {
				settled = true;
			}
			if (!stopped) timer = setTimeout(tick, 4000);
		};
		pollNow = tick;
		tick();
		return () => {
			stopped = true;
			pollNow = null;
			clearTimeout(timer);
		};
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
		try {
			const body = await post('/api/v1/chat/send', { text });
			const sent = (body as { message?: ChatMessage } | null)?.message;
			if (sent && typeof sent.id === 'string' && !messages.some((m) => m.id === sent.id)) {
				// Show the line now; the tick above keeps it until the server copy lands.
				optimistic.add(sent.id);
				messages = [...messages, sent].slice(-200);
			}
		} catch {
			// A swallowed failure reads as the site eating the message: give the
			// text back and say so.
			draft = text;
			toasts.push('Chat', 'Could not send that message. Try again.', 'error');
			return;
		}
		// Show the line now instead of at the next poll tick.
		await pollNow?.().catch(() => {});
	}

	// The reference prints the reader's wall clock in 24h, next to the name.
	function timeOf(at: number) {
		return etHour(new Date(at));
	}

	interface Track {
		title: string;
		artist: string;
		source: string;
		requester: string | null;
		art: string;
		duration: number;
		album?: string;
		stream?: string;
		live?: boolean;
	}
	interface RadioState {
		now: (Track & { elapsed: number; listeners: number }) | null;
		queue: Track[];
		played: Track[];
	}

	let radio = $state<RadioState | null>(null);
	let tuned = $state(false);
	let elapsed = $state(0);
	let anchorElapsed = 0;
	let anchorAt = 0;
	let audio: HTMLAudioElement | undefined = $state();

	const pct = $derived(radio?.now ? Math.min(100, (elapsed / radio.now!.duration) * 100) : 0);

	function fmt(total: number) {
		const s = Math.max(0, Math.floor(total));
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	}

	async function loadRadio() {
		try {
			const res = await fetch('/api/v1/radio');
			if (!res.ok) return;
			const state = (await res.json()) as RadioState;
			// The shell always renders; an idle station shows OFF AIR instead of vanishing.
			radio = state;
			// Re-anchor every poll: the station reports the true position, and free-running
			// ticks drift past the duration.
			anchorAt = Date.now();
			anchorElapsed = state.now?.elapsed ?? 0;
			elapsed = Math.min(anchorElapsed, state.now?.duration ?? Infinity);
		} catch {
			/* offline */
		}
	}

	function toggleTune() {
		if (!audio) return;
		if (tuned) {
			audio.pause();
			tuned = false;
		} else {
			audio
				.play()
				.then(() => (tuned = true))
				.catch(() => (tuned = false));
		}
	}

	$effect(() => {
		loadRadio();
		const id = setInterval(loadRadio, 20_000);
		const tick = setInterval(() => {
			const span = radio?.now?.duration ?? Infinity;
			elapsed = Math.min(anchorElapsed + (Date.now() - anchorAt) / 1000, span);
		}, 1000);
		return () => {
			clearInterval(id);
			clearInterval(tick);
		};
	});

	function toggle(next: boolean) {
		ui.chatOpen = next;
		ui.persist();
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key !== 'Escape') return;
		if (rulesOpen) rulesOpen = false;
		else if (open) toggle(false);
	}}
/>

{#if ui.chatVisible}
	<div
		class="gc-root c-87anbi"
		class:is-tall={tall}
		data-ad-free
		data-doskip="1"
		style="--gc-vh: 100dvh"
	>
		<div class="gc-bar c-87anbi">
			<button class="gc-live c-87anbi" title="Open global chat" onclick={() => toggle(true)}>
				<span class="gc-sr c-87anbi">Open global chat.</span>
				<span class="gc-dot c-87anbi is-live"></span>
				{#if last}
					<span class="gc-slot c-87anbi">
						<span class="gc-who-preview c-87anbi" style="--gc-who: {last.color};">{last.name}</span>
						<span class="gc-say c-87anbi">{last.text}</span>
					</span>
				{:else}
					<span class="gc-slot c-87anbi">
						<span class="gc-say c-87anbi">Global chat</span>
					</span>
				{/if}
				<span class="gc-meta c-87anbi"
					><b class="c-87anbi">{(online || 0).toLocaleString()}</b> here</span
				>
			</button>
		</div>

		<div class="gc-floor c-87anbi" class:is-open={open}>
			<div
				class="gc-scrim c-87anbi"
				class:is-open={open}
				aria-hidden="true"
				onclick={() => toggle(false)}
			></div>
			<div class="gc-matte c-87anbi" class:is-open={open} aria-hidden="true"></div>
			<div class="gc-frame c-87anbi" class:is-open={open} aria-hidden="true"></div>

			<div class="gc-top c-87anbi">
				<div class="gc-head c-87anbi">
					<span class="gc-label c-87anbi">Global</span>
					<span class="gc-here c-87anbi"
						><b class="c-87anbi">{(online || 0).toLocaleString()}</b> here</span
					>
					<span class="gc-tools c-87anbi">
						<button
							class="gc-btn c-87anbi"
							aria-label="Chat rules"
							title="Chat rules"
							onclick={() => (rulesOpen = true)}
						>
							<svg
								viewBox="0 0 16 16"
								width="13"
								height="13"
								fill="none"
								stroke="currentColor"
								stroke-width="1.4"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="c-87anbi"
								><path
									d="M8 1.8 13 3.6v3.9c0 3.1-2.1 5.6-5 6.7-2.9-1.1-5-3.6-5-6.7V3.6z"
									class="c-87anbi"
								></path><path d="M5.8 8 7.3 9.5l2.9-3" class="c-87anbi"></path></svg
							>
						</button>
						<button
							class="gc-btn c-87anbi"
							aria-label="Expand chat"
							title="Expand"
							aria-pressed={tall}
							onclick={() => (tall = !tall)}
						>
							<svg
								viewBox="0 0 16 16"
								width="13"
								height="13"
								fill="none"
								stroke="currentColor"
								stroke-width="1.4"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="c-87anbi"
								><path d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" class="c-87anbi"
								></path></svg
							>
						</button>
						<button
							class="gc-btn c-87anbi"
							aria-label="Close chat"
							title="Close"
							onclick={() => toggle(false)}
						>
							<svg
								viewBox="0 0 16 16"
								width="13"
								height="13"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								aria-hidden="true"
								class="c-87anbi"><path d="M4 4l8 8M12 4l-8 8" class="c-87anbi"></path></svg
							>
						</button>
					</span>
				</div>
				{#if mini && radio?.now}
					<section aria-label="Radio" class="rd-mini c-87anbi" class:is-tuned={tuned}>
						<div
							class="rd-mini-art c-87anbi"
							style:background-image={radio.now!.art ? `url("${radio.now!.art}")` : null}
							style:background-size="cover"
						></div>
						<div class="rd-mini-meta c-87anbi">
							<div class="rd-mini-title c-87anbi">
								<i class="rd-mini-dot c-87anbi"></i>{radio.now!.title}
								{#if radio.now!.live}<span class="rd-mini-live c-87anbi">LIVE</span>{/if}
							</div>
							<div class="rd-mini-sub c-87anbi">
								{radio.now!.artist}{radio.now!.album
									? ` · ${radio.now!.album}`
									: ` · ${radio.now!.source}`}
							</div>
						</div>
						<span class="rd-mini-time c-87anbi" aria-hidden="true">{fmt(radio.now!.duration)}</span>
						<div aria-hidden="true" class="rd-eq rd-mini-eq c-87anbi">
							<i class="c-87anbi"></i><i class="c-87anbi"></i><i class="c-87anbi"></i><i
								class="c-87anbi"
							></i>
						</div>
						<button
							class="rd-mini-more c-87anbi"
							aria-label="Open radio"
							title="Queue, listeners and requests"
							onclick={() => (tall = !tall)}
						>
							<svg
								viewBox="0 0 16 16"
								width="13"
								height="13"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								class="c-87anbi"
								><path d="M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5" class="c-87anbi"
								></path></svg
							>
						</button>
						<button
							class="rd-mini-btn c-87anbi"
							aria-label={tuned ? 'Tuned in' : 'Tune in'}
							aria-pressed={tuned}
							onclick={toggleTune}
						>
							<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" class="c-87anbi"
								><path d="M5 3.4v9.2L13 8z" fill="currentColor" class="c-87anbi"></path></svg
							>
						</button>
						<div class="rd-mini-dial c-87anbi" aria-hidden="true">
							<div class="rd-prog-fill c-87anbi" style="width:{pct}%"></div>
							<i class="rd-dial-ticks c-87anbi"></i>
						</div>
					</section>
				{:else if mini && radio}
					<section aria-label="Radio" class="rd-mini is-off c-87anbi">
						<span class="rd-mini-title c-87anbi"><i class="rd-mini-dot c-87anbi"></i>OFF AIR</span>
						<span class="rd-mini-sub c-87anbi">Nothing queued — request a track</span>
					</section>
				{/if}
			</div>

			<div class="gc-inner c-87anbi" class:has-mini={mini && radio}>
				<div class="gc-main c-87anbi">
					<div class="gc-log c-87anbi" bind:this={scroller}>
						<!-- Rows carry avatars, and an avatar can be megabytes; the panel is hidden until it is opened. -->
						{#if open}
							{#each messages as m, __key (m.id + ':' + __key)}
								<div class="gc-msg c-87anbi" class:is-flash={flashIds.includes(String(m.id))}>
									<div class="gc-av c-87anbi">
										<span class="gc-av-fb c-87anbi"
											>{(m.name || '?').slice(0, 1).toUpperCase()}</span
										>
										{#if m.avatar}
											<img
												src={m.avatar}
												alt=""
												loading="eager"
												class="gc-av-img c-87anbi"
												onerror={(e) => (e.currentTarget as HTMLImageElement).remove()}
											/>
										{/if}
										{#if FRAME_ART[m.frame ?? '']}
											<img
												src={FRAME_ART[m.frame ?? '']}
												alt=""
												aria-hidden="true"
												loading="eager"
												class="gc-av-frame c-87anbi"
											/>
										{/if}
									</div>
									<div class="gc-msg-body c-87anbi">
										<div class="gc-who c-87anbi">
											<span
												class="rn c-87anbi {m.rn_class ?? ''}"
												style="--user-color: {m.color}; --rn-delay: {m.rn_delay ?? '0s'}"
												>{m.name}</span
											>
											<span class="gc-time c-87anbi">{timeOf(m.at)}</span>
										</div>
										<p class="gc-text c-87anbi">{m.text}</p>
									</div>
								</div>
							{/each}
						{/if}
						{#if !messages.length}
							<p class="gc-idle c-87anbi">
								{settled
									? 'No messages yet — say something to start the room.'
									: 'Connecting to the room…'}
							</p>
						{/if}
					</div>

					<div class="gc-compose c-87anbi">
						<div class="gc-av gc-av-me c-87anbi">
							<span class="gc-av-fb gc-av-fb-me c-87anbi"
								>{(user?.username ?? '?').slice(0, 1).toUpperCase()}</span
							>
							{#if user?.pfp}
								<img
									src={user.pfp}
									alt=""
									class="gc-av-img c-87anbi"
									onerror={(e) => (e.currentTarget as HTMLImageElement).remove()}
								/>
							{/if}
						</div>
						<div class="gc-field c-87anbi">
							<div class="gc-edit c-87anbi">
								<div class="gc-mirror c-87anbi" aria-hidden="true">{draft || ' '}</div>
								<textarea
									rows="1"
									enterkeyhint="send"
									placeholder={user ? 'Say something to the room…' : 'Sign in to chat'}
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
							<button
								class="gc-send c-87anbi"
								disabled={!draft.trim()}
								aria-label="Send"
								onclick={submit}
							>
								<svg
									viewBox="0 0 16 16"
									width="14"
									height="14"
									fill="none"
									stroke="currentColor"
									stroke-width="1.6"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									class="c-87anbi"
									><path d="M8 13V3.5M3.5 8L8 3.5 12.5 8" class="c-87anbi"></path></svg
								>
							</button>
						</div>
					</div>
				</div>

				<div class="gc-side-fade c-87anbi" aria-hidden="true"></div>

				{#if radio && wide}
					<aside class="gc-side c-87anbi" aria-label="Radio and people">
						<section class="rd c-87anbi" aria-label="Radio">
							<div class="rd-bg c-87anbi"></div>
							<div class="rd-glass c-87anbi"></div>
							<div class="rd-top c-87anbi">
								<span class="rd-onair c-87anbi"><i class="c-87anbi"></i> On air</span>
							</div>
							<div class="rd-track c-87anbi">
								<div
									class="rd-art c-87anbi"
									style:background-image={radio.now!.art ? `url("${radio.now!.art}")` : null}
									style:background-size="cover"
									style:background-position="center"
								></div>
								<div class="rd-meta c-87anbi">
									<div class="rd-title c-87anbi">{radio.now!.title}</div>
									<div class="rd-artist c-87anbi">{radio.now!.artist}</div>
									<div class="rd-source c-87anbi">{radio.now!.album ?? radio.now!.source}</div>
								</div>
								<div class="rd-eq c-87anbi" class:is-on={tuned}>
									<i class="c-87anbi"></i><i class="c-87anbi"></i><i class="c-87anbi"></i><i
										class="c-87anbi"
									></i>
								</div>
							</div>
							<div class="rd-prog c-87anbi">
								<div class="rd-prog-fill c-87anbi" style="width:{pct}%"></div>
							</div>
							<div class="rd-times c-87anbi">
								<span class="c-87anbi">{fmt(elapsed)}</span>
								<span class="rd-times-for c-87anbi"
									>{#if radio.now!.requester}for <b class="c-87anbi">{radio.now!.requester}</b
										>{:else}AutoDJ{/if}</span
								>
								<span class="c-87anbi">{fmt(radio.now!.duration)}</span>
							</div>
							<div class="rd-controls c-87anbi">
								<button class="rd-tune c-87anbi" type="button" onclick={toggleTune}>
									<svg
										viewBox="0 0 16 16"
										width="12"
										height="12"
										fill="currentColor"
										aria-hidden="true"
										class="c-87anbi"><path d="M4 2.6v10.8L13 8z" class="c-87anbi"></path></svg
									>
									<span class="c-87anbi">{tuned ? 'Tuned in' : 'Tune in'}</span>
									<span class="rd-tune-hint c-87anbi">live</span>
								</button>
							</div>
							<audio
								bind:this={audio}
								src={radio?.now?.stream ?? '/audio/radio-preview.wav'}
								loop
								preload="none"
							></audio>
						</section>

						<section class="sd-sec sd-tracks c-87anbi">
							<header class="sd-h c-87anbi">
								<span class="c-87anbi">Up next</span>
								<button
									class="sd-req-btn c-87anbi"
									type="button"
									onclick={() =>
										toasts.push('Request', 'Track requests are not open yet.', 'default')}
									>Request</button
								>
							</header>
							<ol class="sd-queue c-87anbi is-clipped">
								{#each radio.queue as track}
									<li class="sd-q c-87anbi">
										<span class="sd-q-art c-87anbi" style="background:{track.art}"></span>
										<span class="sd-q-meta c-87anbi">
											<span class="sd-q-title c-87anbi">{track.title}</span>
											<span class="sd-q-sub c-87anbi">{track.artist}</span>
										</span>
										<span class="sd-q-by c-87anbi" class:sd-q-auto={!track.requester}
											>{track.requester ?? 'AutoDJ'}</span
										>
									</li>
								{/each}
								<li class="sd-divider c-87anbi">Just played</li>
								{#each radio.played as track}
									<li class="sd-q is-played c-87anbi">
										<span class="sd-q-art c-87anbi" style="background:{track.art}"></span>
										<span class="sd-q-meta c-87anbi">
											<span class="sd-q-title c-87anbi">{track.title}</span>
											<span class="sd-q-sub c-87anbi">{track.artist}</span>
										</span>
										<span class="sd-q-by c-87anbi" class:sd-q-auto={!track.requester}
											>{track.requester ?? 'AutoDJ'}</span
										>
									</li>
								{/each}
							</ol>
						</section>
					</aside>
				{/if}
			</div>

			<div class="gc-rules c-87anbi" class:is-open={rulesOpen}>
				<div
					class="gc-rules-catch c-87anbi"
					role="presentation"
					onclick={() => (rulesOpen = false)}
				></div>
				<section
					class="gc-rules-panel c-87anbi"
					role="dialog"
					aria-modal="true"
					aria-labelledby="gc-rules-title"
					aria-hidden={!rulesOpen}
				>
					<header class="gc-rules-h c-87anbi">
						<span id="gc-rules-title" class="c-87anbi">Chat rules</span>
						<button
							class="gc-btn c-87anbi"
							aria-label="Close rules"
							title="Close"
							onclick={() => (rulesOpen = false)}
						>
							<svg
								viewBox="0 0 16 16"
								width="13"
								height="13"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								aria-hidden="true"
								class="c-87anbi"><path d="M4 4l8 8M12 4l-8 8" class="c-87anbi"></path></svg
							>
						</button>
					</header>
					<div class="gc-rules-body c-87anbi">
						<p class="gc-rules-lead c-87anbi">
							This room is open to everyone, younger viewers included. Keep it friendly.
						</p>
						<ol class="gc-rules-list c-87anbi">
							{#each RULES as [title, body]}
								<li class="c-87anbi"><b class="c-87anbi">{title}</b> {body}</li>
							{/each}
						</ol>
						<p class="gc-rules-ladder c-87anbi">
							The automod removes messages that break these and warns you in the chat. Keep breaking
							them and it times you out. Moderators can still time you out or ban you.
						</p>
					</div>
					<footer class="gc-rules-f c-87anbi">
						<a class="gc-rules-more c-87anbi" href="/guidelines">Full guidelines</a>
						<button class="gc-rules-ok c-87anbi" type="button" onclick={() => (rulesOpen = false)}
							>I agree</button
						>
					</footer>
				</section>
			</div>
		</div>
	</div>
{/if}

<style>
	.gc-av {
		overflow: visible;
	}
	.gc-av-frame {
		position: absolute;
		inset: -18%;
		width: 136%;
		height: 136%;
		object-fit: contain;
		pointer-events: none;
	}

	.rd-mini-live {
		margin-left: 6px;
		padding: 1px 4px;
		border-radius: 3px;
		background: rgb(239 68 68 / 0.18);
		color: #f87171;
		font-size: 8px;
		font-weight: 700;
		letter-spacing: 0.08em;
	}

	.rd-mini.is-off {
		opacity: 0.75;
		gap: 8px;
		padding-left: 12px;
	}
	.rd-mini.is-off .rd-mini-dot {
		background: #52525b;
	}

	/* The bar rides just above the mobile bottom nav, as it does on the original. */
	:global(.gc-root.c-87anbi) {
		--gc-bar-offset: 0px;
	}

	@media (max-width: 1023px) {
		:global(.gc-root.c-87anbi) {
			--gc-bar-offset: 67px;
		}
	}

	.gc-radio {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		margin-left: 10px;
		padding: 6px 10px;
		border-radius: 8px;
		background: rgb(255 255 255 / 0.04);
		color: #e4e4e7;
		font-size: 12px;
	}
	.gc-radio-open:hover {
		background: rgb(255 255 255 / 0.07);
	}
	.gc-radio-dot {
		width: 6px;
		height: 6px;
		flex: none;
		border-radius: 9999px;
		background: #ef4444;
	}
	.gc-radio-label {
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.1em;
		color: #f87171;
	}
	.gc-radio-track {
		max-width: 220px;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-weight: 600;
		color: #fff;
	}
	.gc-radio-artist {
		max-width: 160px;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: #a1a1aa;
	}
	.gc-radio-live {
		padding: 1px 4px;
		border-radius: 3px;
		background: rgb(239 68 68 / 0.18);
		color: #f87171;
		font-size: 8px;
		font-weight: 700;
		letter-spacing: 0.08em;
	}

	.gc-radio-art {
		width: 26px;
		height: 26px;
		flex: none;
		border-radius: 4px;
		object-fit: cover;
	}
	.gc-radio-open {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: inherit;
		font: inherit;
	}
	.gc-radio-tune {
		flex: none;
		padding: 3px 8px;
		border-radius: 9999px;
		background: rgb(239 68 68 / 0.16);
		color: #fca5a5;
		font-size: 10px;
		font-weight: 700;
	}
	.gc-radio-tune:hover {
		background: rgb(239 68 68 / 0.26);
		color: #fff;
	}
	.rd-times-for {
		margin: 0 auto;
		color: rgb(231 233 228 / 0.5);
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 10px;
		letter-spacing: 0.04em;
		text-align: center;
	}
	.rd-times-for b {
		color: rgb(231 233 228 / 0.78);
		font-weight: 600;
	}
	:global(.gc-floor .gc-scrim.c-87anbi) {
		z-index: 0;
	}
</style>
