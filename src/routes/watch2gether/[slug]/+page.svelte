<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import Player from '$lib/components/Player.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { needsSeek, positionAt, type Playback } from '$lib/room-sync';

	type Member = { id: string; username: string; pfp: string; level: number; role: string };
	type Row = {
		id: string;
		label: string;
		provider: string;
		language: 'sub' | 'dub';
		hls: string;
		kind: string;
		subtitles: { label: string; lang: string; url: string; default?: boolean }[];
	};
	type QueueRow = {
		id: string;
		anime_id: string;
		episode_id: string;
		anime_title: string;
		cover: string;
	};

	const payload = $derived(page.data as any);
	const slug = $derived(String(payload?.room?.slug ?? ''));
	const signedIn = $derived(Boolean(session.user));

	let room = $state<any>(untrack(() => payload?.room ?? {}));
	let anime = $state<any>(untrack(() => payload?.anime ?? null));
	let episodes = $state<any[]>(untrack(() => payload?.episodes ?? []));
	let members = $state<Member[]>(untrack(() => payload?.members ?? []));
	let playback = $state<Playback>(
		untrack(() => payload?.playback ?? { position: 0, playing: false, updated_at: null })
	);
	let queue = $state<QueueRow[]>(untrack(() => payload?.queue ?? []));
	let isHost = $state(Boolean(untrack(() => payload?.is_host)));
	let canControl = $state(Boolean(untrack(() => payload?.can_control)));
	let lockedByPassword = $state(Boolean(untrack(() => payload?.locked_by_password)));
	let episodeId = $state(String(untrack(() => payload?.room?.episode_id ?? '1')));
	let serverId = $state(String(untrack(() => payload?.room?.server_id ?? '')));
	let lang = $state<'sub' | 'dub'>(untrack(() => (payload?.room?.lang === 'dub' ? 'dub' : 'sub')));
	let locked = $state(Boolean(untrack(() => payload?.room?.locked)));
	let autoNext = $state(untrack(() => payload?.room?.auto_next !== false));

	let player = $state<Player | null>(null);
	let servers = $state<Row[]>([]);
	let resolving = $state(false);
	let resolveError = $state('');
	let syncNote = $state('');
	let tab = $state<'chat' | 'people' | 'queue' | 'room'>('chat');
	let password = $state('');
	let gateBusy = $state(false);

	const active = $derived(servers.find((row) => row.id === serverId) ?? servers[0] ?? null);
	const src = $derived(active?.hls ?? '');
	const tracks = $derived(active?.subtitles ?? []);
	const ended = $derived(Boolean(room.ended_at) || room.status === 'ended');
	const subtitleRows = $derived(servers.filter((row) => row.language === 'sub'));
	const dubRows = $derived(servers.filter((row) => row.language === 'dub'));
	const episodeRow = $derived(
		episodes.find((ep) => String(ep.number) === String(episodeId) || ep.episode_id === episodeId) ?? null
	);
	const poster = $derived(anime?.banner_image || anime?.cover_image?.extra_large || '');
	const title = $derived(
		anime?.title?.english || anime?.title?.romaji || room?.name || 'Watch party'
	);
	const inviteCode = $derived(slug);

	const TABS = [
		{ key: 'chat' as const, label: 'Chat' },
		{ key: 'people' as const, label: 'People' },
		{ key: 'queue' as const, label: 'Queue' },
		{ key: 'room' as const, label: 'Room' }
	];

	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

	async function resolveStreams() {
		if (!room?.anime_id) return;
		resolving = true;
		resolveError = '';
		try {
			for (let attempt = 0; attempt < 4; attempt++) {
				const res = await fetch(
					`/api/v1/stream/resolve?anime=${encodeURIComponent(room.anime_id)}&ep=${encodeURIComponent(
						episodeId
					)}&lang=${lang}&fast=1`
				).catch(() => null);
				const body = await res?.json().catch(() => null);
				const rows: Row[] = (body?.servers ?? []).filter((row: Row) => Boolean(row?.hls));
				if (rows.length) {
					servers = rows;
					const pinned = rows.find((row) => row.id === serverId);
					if (!pinned) serverId = rows[0].id;
					resolving = false;
					return;
				}
				await sleep(700 + attempt * 700);
			}
			servers = [];
			resolveError = 'No server answered for this episode yet.';
		} finally {
			resolving = false;
		}
	}

	/** Merge the flat state payload into the values the page renders. */
	function applyState(body: any) {
		if (!body?.success) return;
		members = body.members ?? members;
		playback = body.playback ?? playback;
		canControl = Boolean(body.can_control);
		isHost = Boolean(body.is_host);
		locked = Boolean(body.locked);
		lockedByPassword = Boolean(body.locked_by_password);
		queue = body.queue ?? queue;
		if (body.episode_id && String(body.episode_id) !== String(episodeId)) {
			episodeId = String(body.episode_id);
			servers = [];
			void resolveStreams();
		}
		if (body.server_id && body.server_id !== serverId) serverId = body.server_id;
		if (body.lang === 'sub' || body.lang === 'dub') lang = body.lang;
		if (Array.isArray(body.reactions)) spawnReactions(body.reactions);
	}

	async function refresh() {
		if (!slug) return;
		const res = await fetch(`/api/v1/watch2gether/rooms/${slug}/state`).catch(() => null);
		const body = await res?.json().catch(() => null);
		applyState(body);
		follow();
	}

	let publishing = false;
	let lastSent = { position: -1, playing: false, at: 0 };

	/** The host tells the room where playback is. Controls land immediately; the
	 *  heartbeat keeps a paused room honest. */
	async function publish(force = false) {
		if (!player || !canControl || ended || publishing) return;
		const position = Math.round(player.currentTime() * 10) / 10;
		const playing = player.isPlaying();
		const now = Date.now();
		if (
			!force &&
			Math.abs(position - lastSent.position) < 0.35 &&
			playing === lastSent.playing &&
			now - lastSent.at < 2500
		)
			return;
		if (!force && now - lastSent.at < 300) return;
		publishing = true;
		lastSent = { position, playing, at: now };
		await fetch(`/api/v1/watch2gether/rooms/${slug}/playback`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ position, playing })
		}).catch(() => null);
		publishing = false;
	}

	/** Everyone but the driver is moved to where the room says playback is. */
	function follow() {
		if (!player || canControl || ended) return;
		const expected = positionAt(playback);
		const drift = player.currentTime() - expected;
		if (playback.playing && !player.isPlaying()) player.play();
		if (!playback.playing && player.isPlaying()) player.pause();
		if (needsSeek(player.currentTime(), playback)) {
			player.seekTo(expected);
			player.setRate(1);
			syncNote = `Jumped ${Math.abs(drift).toFixed(1)}s to stay with the room`;
			setTimeout(() => (syncNote = ''), 3500);
		} else if (playback.playing && Math.abs(drift) > 0.45) {
			player.setRate(drift < 0 ? 1.06 : 0.94);
		} else {
			player.setRate(1);
		}
	}

	function onProgress(time: number) {
		if (canControl) void publish();
		else follow();
		void time;
	}

	async function post(path: string, body: unknown = {}) {
		const res = await fetch(`/api/v1/watch2gether/rooms/${slug}${path}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		}).catch(() => null);
		const json = await res?.json().catch(() => null);
		if (!json?.success) {
			const message =
				json?.reason === 'host'
					? 'Only the host can do that.'
					: json?.message || 'That did not go through.';
			toasts.push('Watch party', message, 'error');
		}
		return json;
	}

	async function changeEpisode(next: string, nextLang = lang) {
		if (!canControl) return;
		const res = await post('/episode', { episode_id: next, lang: nextLang });
		if (res?.success) {
			episodeId = next;
			lang = nextLang;
			playback = res.playback ?? playback;
			servers = [];
			void resolveStreams();
		}
	}

	async function pickServer(row: Row) {
		serverId = row.id;
		if (row.language !== lang) lang = row.language;
		if (canControl) await post('/settings', { server_id: row.id, lang: row.language });
	}

	async function onEnded() {
		if (!canControl || !autoNext) return;
		if (queue.length) {
			const next = queue[0];
			await changeEpisode(next.episode_id);
			await post('/queue', { index: 0 });
			return;
		}
		const index = episodes.findIndex((ep) => String(ep.number) === String(episodeId));
		const next = index >= 0 ? episodes[index + 1] : null;
		if (next) await changeEpisode(String(next.number));
	}

	/* ------------------------------------------------------------------ chat -- */

	let messages = $state<{ id: string; body: string; at: string; username: string; pfp: string; user_id: string }[]>(
		[]
	);
	let chatSince = 0;
	let text = $state('');
	let chatBox: HTMLDivElement | undefined = $state();
	const systemLine = (body: string) => (body ?? '').startsWith('Episode ') || body.startsWith('The host') || body.endsWith('is now hosting');

	async function refreshChat() {
		if (!slug) return;
		const res = await fetch(
			`/api/v1/watch2gether/rooms/${slug}/chat${chatSince ? `?since=${chatSince}` : ''}`
		).catch(() => null);
		const body = await res?.json().catch(() => null);
		if (!body?.success) return;
		const incoming = (body.messages ?? []) as typeof messages;
		if (!incoming.length) return;
		const seen = new Set(messages.map((m) => m.id));
		const fresh = incoming.filter((m) => !seen.has(m.id));
		if (fresh.length) {
			messages = [...messages, ...fresh].slice(-300);
			chatSince = Math.max(chatSince, ...incoming.map((m) => Date.parse(m.at) || 0));
			requestAnimationFrame(() => {
				if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
			});
		}
	}

	async function send() {
		const body = text.trim();
		if (!body) return;
		if (!signedIn) {
			toasts.push('Watch party', 'Sign in to chat.', 'error');
			return;
		}
		if (body?.startsWith('/') && canControl) {
			text = '';
			await command(body);
			return;
		}
		text = '';
		const res = await fetch(`/api/v1/watch2gether/rooms/${slug}/chat`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ body })
		}).catch(() => null);
		const json = await res?.json().catch(() => null);
		if (json?.success && json.message) {
			messages = [...messages, json.message].slice(-300);
			chatSince = Math.max(chatSince, Date.parse(json.message.at) || 0);
		}
	}

	async function command(line: string) {
		const [raw, ...rest] = line.slice(1).split(/\s+/);
		const arg = rest.join(' ');
		if (raw === 'play') {
			player?.play();
			await publish(true);
		} else if (raw === 'pause') {
			player?.pause();
			await publish(true);
		} else if (raw === 'seek' && arg) {
			const seconds = Number(arg);
			if (Number.isFinite(seconds)) {
				player?.seekTo(seconds);
				await publish(true);
			}
		} else if (raw === 'ep' && arg) {
			await changeEpisode(arg);
		} else if (raw === 'next') {
			await onEnded();
		} else if (raw === 'lock') {
			await toggleLock();
		} else {
			toasts.push('Commands', '/play /pause /seek 90 /ep 3 /next /lock', 'default');
		}
	}

	/* ------------------------------------------------------------- reactions -- */

	let bursts = $state<{ key: string; emoji: string; left: number }[]>([]);
	const seenReactions = new Set<string>();
	const EMOJI = ['🔥', '❤️', '😂', '😮', '👏', '🎉'];

	function spawnReactions(rows: any[]) {
		for (const row of rows ?? []) {
			if (!row?.id || seenReactions.has(row.id)) continue;
			seenReactions.add(row.id);
			const key = row.id;
			bursts = [...bursts, { key, emoji: row.emoji, left: 20 + Math.random() * 60 }].slice(-24);
			setTimeout(() => {
				bursts = bursts.filter((burst) => burst.key !== key);
			}, 2600);
		}
	}

	async function react(emoji: string) {
		if (!signedIn) {
			toasts.push('Watch party', 'Sign in to react.', 'error');
			return;
		}
		await fetch(`/api/v1/watch2gether/rooms/${slug}/react`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ emoji })
		}).catch(() => null);
	}

	/* -------------------------------------------------------------- host ops -- */

	async function toggleLock() {
		locked = !locked;
		await post('/settings', { locked });
	}

	async function toggleAutoNext() {
		autoNext = !autoNext;
		await post('/settings', { auto_next: autoNext });
	}

	async function kick(member: Member) {
		if (!confirm(`Remove ${member.username} from the party?`)) return;
		await post('/kick', { user_id: member.id });
		await refresh();
	}

	async function transfer(member: Member) {
		if (!confirm(`Make ${member.username} the host?`)) return;
		const res = await post('/transfer', { user_id: member.id });
		if (res?.success) await refresh();
	}

	async function endParty() {
		if (!confirm('End this party for everyone?')) return;
		const res = await post('/end');
		if (res?.success) room = { ...room, status: 'ended', ended_at: new Date().toISOString() };
	}

	async function unlock() {
		if (!password.trim()) return;
		gateBusy = true;
		const res = await fetch(`/api/v1/watch2gether/rooms/${slug}/join`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ password })
		}).catch(() => null);
		const body = await res?.json().catch(() => null);
		gateBusy = false;
		if (body?.success) {
			lockedByPassword = false;
			applyState(body);
			room = { ...room, ...body.room };
			members = body.members ?? members;
			playback = body.playback ?? playback;
			void resolveStreams();
		} else {
			toasts.push('Watch party', 'That password is not right.', 'error');
		}
	}

	function copyInvite() {
		const url = `${location.origin}/watch2gether/${slug}`;
		void navigator.clipboard?.writeText(url);
		toasts.push('Invite', 'Room link copied.', 'success');
	}

	function join() {
		if (!signedIn) {
			toasts.push('Watch party', 'Sign in to join the room.', 'error');
			return;
		}
		void post('/join');
	}

	/* --------------------------------------------------------------- ticking -- */

	let stateTimer: ReturnType<typeof setInterval> | null = null;
	let chatTimer: ReturnType<typeof setInterval> | null = null;
	let beatTimer: ReturnType<typeof setInterval> | null = null;
	let visibility: DocumentVisibilityState = 'visible';

	onMount(() => {
		void refreshChat();
		void resolveStreams();
		if (signedIn) void post('/join');
		stateTimer = setInterval(() => {
			if (visibility === 'hidden') return;
			void refresh();
		}, 1000);
		chatTimer = setInterval(() => {
			if (visibility === 'hidden') return;
			void refreshChat();
		}, 1500);
		beatTimer = setInterval(() => {
			if (visibility === 'hidden' || !canControl) return;
			void publish(true);
		}, 4000);
		const onVisibility = () => {
			visibility = document.visibilityState;
		};
		document.addEventListener('visibilitychange', onVisibility);
		return () => document.removeEventListener('visibilitychange', onVisibility);
	});

	onDestroy(() => {
		if (stateTimer) clearInterval(stateTimer);
		if (chatTimer) clearInterval(chatTimer);
		if (beatTimer) clearInterval(beatTimer);
		// SSR tears the component down too; only a real browser has a session to leave.
		if (browser && signedIn) {
			void fetch(`/api/v1/watch2gether/rooms/${slug}/leave`, { method: 'POST' }).catch(() => null);
		}
	});

</script>

<svelte:head>
	<title>{room.name ?? 'Watch party'} — Re:ANIME</title>
	<meta name="description" content={`Watch ${title} together, in sync, with ${members.length || 1} others.`} />
</svelte:head>

{#if lockedByPassword}
	<div class="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4">
		<div class="rounded-2xl border border-white/10 bg-[#0b0c11] p-6">
			<h1 class="text-lg font-bold text-white">This party is private</h1>
			<p class="mt-1 text-sm text-zinc-400">Ask the host for the password to {room.name}.</p>
			<form
				class="mt-4 flex gap-2"
				onsubmit={(event) => {
					event.preventDefault();
					void unlock();
				}}
			>
				<input
					bind:value={password}
					type="password"
					placeholder="Room password"
					class="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/50"
				/>
				<button
					class="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-black disabled:opacity-50"
					disabled={gateBusy}>Enter</button
				>
			</form>
		</div>
	</div>
{:else}
	<div class="mx-auto max-w-[1680px] px-3 pt-20 pb-24 sm:px-5 lg:pb-10">
		<div class="mb-3 flex flex-wrap items-center gap-2">
			<a href="/watch2gether" class="text-xs text-zinc-500 hover:text-white">← All parties</a>
			<span class="text-xs text-zinc-700">/</span>
			<h1 class="truncate text-base font-bold text-white sm:text-lg">{room.name}</h1>
			<span
				class="rounded border px-1.5 py-0.5 text-[10px] font-black tracking-widest uppercase {ended
					? 'border-zinc-600 text-zinc-400'
					: playback.playing
						? 'border-primary/50 bg-primary/10 text-primary'
						: 'border-amber-500/40 bg-amber-500/10 text-amber-300'}">{ended
					? 'ended'
					: playback.playing
						? 'live'
						: 'waiting'}</span
			>
			{#if isHost}
				<span class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">HOST</span>
			{/if}
			<span class="text-xs text-zinc-500">{members.length} watching</span>
			{#if room.locked}
				<span class="rounded border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300"
					>locked</span
				>
			{/if}
			<div class="ml-auto flex items-center gap-2">
				<button
					class="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-primary/40 hover:text-white"
					onclick={copyInvite}>Invite</button
				>
				{#if !signedIn}
					<button
						class="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-black"
						onclick={join}>Join</button
					>
				{/if}
			</div>
		</div>

		<div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_370px]">
			<div class="min-w-0">
				<div class="relative aspect-video overflow-hidden rounded-xl bg-black">
					{#if src}
						{#key `${episodeId}:${active?.id ?? ''}`}
							<Player
								bind:this={player}
								{src}
								{poster}
								title={`${title} · Episode ${episodeId}`}
								{tracks}
								startAt={positionAt(playback)}
								autoPlay={canControl ? false : playback.playing}
								onprogress={onProgress}
								onended={onEnded}
							/>
						{/key}
					{:else}
						<div
							class="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#0a0b10] to-black text-center"
						>
							{#if resolving}
								<span class="size-8 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
								></span>
								<p class="text-xs text-zinc-500">Finding a server for episode {episodeId}…</p>
							{:else if resolveError}
								<p class="text-sm text-zinc-300">{resolveError}</p>
								<button
									class="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white"
									onclick={() => resolveStreams()}>Try again</button
								>
							{:else}
								<p class="text-sm text-zinc-300">This title has no stream to party on.</p>
								<a href="/watch2gether" class="text-xs text-primary">Back to the lobby</a>
							{/if}
						</div>
					{/if}

					<!-- reactions float over the frame, never blocking a click -->
					<div class="pointer-events-none absolute inset-0 overflow-hidden">
						{#each bursts as burst (burst.key)}
							<span
								class="absolute bottom-6 animate-[floatUp_2.6s_ease-out_forwards] text-2xl"
								style={`left:${burst.left}%`}>{burst.emoji}</span
							>
						{/each}
					</div>
				</div>

				<div class="mt-2 flex flex-wrap items-center gap-2">
					<button
						class="rounded-lg border border-white/10 px-2 py-1 text-xs font-semibold text-zinc-300 hover:text-white disabled:opacity-40"
						disabled={!canControl || ended}
						onclick={() => {
							const index = episodes.findIndex(
								(ep) => String(ep.number) === String(episodeId) || ep.episode_id === episodeId
							);
							const prev = index > 0 ? episodes[index - 1] : null;
							if (prev) void changeEpisode(String(prev.number));
						}}>‹ Prev</button
					>
					<button
						class="rounded-lg border border-white/10 px-2 py-1 text-xs font-semibold text-zinc-300 hover:text-white disabled:opacity-40"
						disabled={!canControl || ended}
						onclick={() => {
							const index = episodes.findIndex(
								(ep) => String(ep.number) === String(episodeId) || ep.episode_id === episodeId
							);
							const next = index >= 0 ? episodes[index + 1] : null;
							if (next) void changeEpisode(String(next.number));
						}}>Next ›</button
					>
					{#if !canControl && !ended}
						<button
							class="rounded-lg border border-primary/40 px-2 py-1 text-xs font-semibold text-primary"
							onclick={() => {
								player?.seekTo(positionAt(playback));
								if (playback.playing) player?.play();
							}}>Sync to room</button
						>
					{/if}
					<span class="ml-auto text-[11px] text-zinc-500">
						{#if canControl}
							You are driving this room · everyone follows you
						{:else if ended}
							The host ended this party
						{:else}
							Following the host
						{/if}
					</span>
				</div>
				{#if syncNote}
					<p class="mt-1 text-[11px] text-primary">{syncNote}</p>
				{/if}

				<!-- reactions -->
				<div class="mt-2 flex items-center gap-1.5">
					{#each EMOJI as emoji (emoji)}
						<button
							class="rounded-full border border-white/10 px-2 py-1 text-sm transition hover:scale-110 hover:border-primary/40"
							onclick={() => react(emoji)}
							aria-label={`React ${emoji}`}>{emoji}</button
						>
					{/each}
					<span class="ml-2 hidden text-[11px] text-zinc-600 sm:inline">Reactions show for everyone</span>
				</div>

				<!-- servers -->
				<div class="mt-4 rounded-xl border border-white/5 bg-[#0a0b10] p-3">
					<div class="flex items-center gap-2">
						<h2 class="text-xs font-bold tracking-widest text-zinc-400 uppercase">Servers</h2>
						{#if isHost}
							<span class="text-[10px] text-zinc-600">host picks the feed for the room</span>
						{/if}
					</div>
					<div class="mt-2 space-y-2">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="w-10 text-[10px] font-bold tracking-wider text-zinc-500">SUB</span>
							{#each subtitleRows as row (row.id)}
								<button
									class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition {row.id ===
									active?.id
										? 'border-primary bg-primary/15 text-primary'
										: 'border-white/10 text-zinc-300 hover:border-white/25'}"
									disabled={!canControl}
									onclick={() => pickServer(row)}
									title={`${row.provider} · ${row.label}`}>{row.label}</button
								>
							{:else}
								<span class="text-[11px] text-zinc-600">none</span>
							{/each}
						</div>
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="w-10 text-[10px] font-bold tracking-wider text-zinc-500">DUB</span>
							{#each dubRows as row (row.id)}
								<button
									class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition {row.id ===
									active?.id
										? 'border-primary bg-primary/15 text-primary'
										: 'border-white/10 text-zinc-300 hover:border-white/25'}"
									disabled={!canControl}
									onclick={() => pickServer(row)}
									title={`${row.provider} · ${row.label}`}>{row.label}</button
								>
							{:else}
								<span class="text-[11px] text-zinc-600">none</span>
							{/each}
						</div>
					</div>
				</div>

				<!-- episodes -->
				<div class="mt-3 rounded-xl border border-white/5 bg-[#0a0b10] p-3">
					<div class="flex items-center justify-between">
						<h2 class="text-xs font-bold tracking-widest text-zinc-400 uppercase">Episodes</h2>
						<span class="text-[11px] text-zinc-500">
							{episodeRow ? `Watching ${episodeRow.title}` : `Episode ${episodeId}`}
						</span>
					</div>
					<div class="mt-2 grid max-h-44 grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-10 lg:grid-cols-12">
						{#each episodes as ep (ep.number)}
							<button
								class="rounded-lg border py-1.5 text-[11px] font-bold transition {String(ep.number) ===
								String(episodeId)
									? 'border-primary bg-primary/15 text-primary'
									: 'border-white/10 text-zinc-300 hover:border-white/25'}"
								disabled={!canControl || ended}
								onclick={() => changeEpisode(String(ep.number))}>{ep.number}</button
							>
						{/each}
					</div>
				</div>
			</div>

			<!-- right rail -->
			<aside class="flex min-h-[520px] flex-col rounded-xl border border-white/5 bg-[#0a0b10] lg:h-[calc(100vh-9rem)]">
				<div class="flex shrink-0 items-center gap-1 border-b border-white/5 p-1.5">
					{#each TABS as entry (entry.key)}
						<button
							class="flex-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition {tab === entry.key
								? 'bg-white/10 text-white'
								: 'text-zinc-500 hover:text-zinc-300'}"
							onclick={() => (tab = entry.key)}
							>{entry.key === 'people'
								? `People ${members.length}`
								: entry.key === 'queue'
									? `Queue ${queue.length}`
									: entry.label}</button
						>
					{/each}
				</div>

				{#if tab === 'chat'}
					<div bind:this={chatBox} class="flex-1 space-y-2 overflow-y-auto p-3">
						{#each messages as message (message.id)}
							{#if message.user_id === 'system' || systemLine(message.body)}
								<p class="text-center text-[11px] text-zinc-500">— {message.body} —</p>
							{:else}
								<div class="flex gap-2">
									<img
										src={message.pfp || '/rover.jpg'}
										alt={message.username}
										class="mt-0.5 size-6 shrink-0 rounded-full object-cover"
									/>
									<div class="min-w-0">
										<div class="flex items-baseline gap-1.5">
											<span class="text-[11px] font-bold text-zinc-300">{message.username}</span>
											<span class="text-[10px] text-zinc-600"
												>{new Date(message.at).toLocaleTimeString([], {
													hour: '2-digit',
													minute: '2-digit'
												})}</span
											>
										</div>
										<p class="text-sm break-words text-zinc-200">{message.body}</p>
									</div>
								</div>
							{/if}
						{:else}
							<p class="py-10 text-center text-xs text-zinc-500">
								{signedIn ? 'Say something — the room sees it instantly.' : 'Sign in to join the chat.'}
							</p>
						{/each}
					</div>
					<form
						class="flex shrink-0 gap-1.5 border-t border-white/5 p-2"
						onsubmit={(event) => {
							event.preventDefault();
							void send();
						}}
					>
						<input
							bind:value={text}
							placeholder={signedIn ? (canControl ? 'Message or /command…' : 'Message…') : 'Sign in to chat'}
							disabled={!signedIn}
							maxlength="400"
							class="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none focus:border-primary/50 disabled:opacity-50"
						/>
						<button
							type="submit"
							disabled={!signedIn}
							class="rounded-lg bg-primary px-3 text-[11px] font-bold text-black disabled:opacity-50">Send</button
						>
					</form>
				{:else if tab === 'people'}
					<div class="flex-1 overflow-y-auto p-2">
						{#each members as member (member.id)}
							<div class="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
								<img src={member.pfp || '/rover.jpg'} alt={member.username} class="size-7 rounded-full object-cover" />
								<div class="min-w-0">
									<p class="truncate text-xs font-semibold text-zinc-200">
										{member.username}
										{#if member.id === room.host_id}<span class="ml-1 text-[10px] text-primary">host</span>{/if}
									</p>
									<p class="text-[10px] text-zinc-600">Level {member.level}</p>
								</div>
								{#if isHost && member.id !== room.host_id}
									<div class="ml-auto flex gap-1">
										<button
											class="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-white"
											onclick={() => transfer(member)}>Make host</button
										>
										<button
											class="rounded border border-red-500/30 px-1.5 py-0.5 text-[10px] text-red-300 hover:bg-red-500/10"
											onclick={() => kick(member)}>Kick</button
										>
									</div>
								{/if}
							</div>
						{:else}
							<p class="py-10 text-center text-xs text-zinc-500">Nobody here yet.</p>
						{/each}
					</div>
				{:else if tab === 'queue'}
					<div class="flex-1 overflow-y-auto p-2">
						{#each queue as item, index (item.id)}
							<div class="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
								{#if item.cover}
									<img src={item.cover} alt={item.anime_title} class="h-12 w-9 rounded object-cover" />
								{/if}
								<div class="min-w-0">
									<p class="truncate text-xs font-semibold text-zinc-200">{item.anime_title}</p>
									<p class="text-[10px] text-zinc-500">Episode {item.episode_id}</p>
								</div>
								{#if isHost}
									<button
										class="ml-auto rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-white"
										onclick={async () => {
											await post('/queue', { index });
										}}>Remove</button
									>
								{/if}
							</div>
						{:else}
							<div class="px-2 py-10 text-center">
								<p class="text-xs text-zinc-500">
									{#if isHost}Queue an episode and the room rolls into it automatically.{:else}The host has not queued anything yet.{/if}
								</p>
								{#if isHost}
									<button
										class="mt-3 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-white"
										onclick={async () => {
											const next = episodes.find(
												(ep) => String(ep.number) === String(Number(episodeId) + 1)
											);
											if (!next) {
												toasts.push('Queue', 'No next episode to queue.', 'default');
												return;
											}
											await post('/queue', { episode_id: String(next.number) });
											await refresh();
										}}>Queue the next episode</button
									>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<div class="flex-1 space-y-4 overflow-y-auto p-3">
						<div>
							<h3 class="text-[10px] font-bold tracking-widest text-zinc-500 uppercase">Room</h3>
							<p class="mt-1 text-sm font-semibold text-white">{room.name}</p>
							<p class="mt-0.5 text-[11px] text-zinc-500">{title} · Episode {episodeId}</p>
							<div class="mt-2 flex items-center gap-2">
								<span class="rounded bg-white/5 px-2 py-1 font-mono text-[10px] text-zinc-400">{inviteCode}</span>
								<button class="text-[11px] text-primary" onclick={copyInvite}>copy link</button>
							</div>
						</div>
						{#if isHost}
							<div class="space-y-2 border-t border-white/5 pt-3">
								<h3 class="text-[10px] font-bold tracking-widest text-zinc-500 uppercase">Host controls</h3>
								<label class="flex items-center justify-between text-xs text-zinc-300">
									<span>Lock playback to me</span>
									<input type="checkbox" checked={locked} onchange={toggleLock} class="accent-primary" />
								</label>
								<label class="flex items-center justify-between text-xs text-zinc-300">
									<span>Auto-play the next episode</span>
									<input type="checkbox" checked={autoNext} onchange={toggleAutoNext} class="accent-primary" />
								</label>
								<button
									class="w-full rounded-lg border border-red-500/30 px-3 py-1.5 text-[11px] font-bold text-red-300 hover:bg-red-500/10"
									onclick={endParty}>End party</button
								>
							</div>
						{:else}
							<p class="border-t border-white/5 pt-3 text-[11px] text-zinc-500">
								The host controls playback. You can chat, react, and switch your own subtitles.
							</p>
						{/if}
					</div>
				{/if}
			</aside>
		</div>
	</div>
{/if}

<style>
	@keyframes floatUp {
		0% {
			opacity: 0;
			transform: translateY(0) scale(0.8);
		}
		15% {
			opacity: 1;
			transform: translateY(-10px) scale(1.1);
		}
		100% {
			opacity: 0;
			transform: translateY(-160px) scale(1);
		}
	}
</style>
