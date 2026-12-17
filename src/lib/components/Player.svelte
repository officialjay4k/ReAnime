<script lang="ts">
	import { onMount } from 'svelte';
	import Hls from 'hls.js';
	import { ui } from '$lib/stores/app.svelte';

	let {
		src,
		fallback = '',
		poster = '',
		title = '',
		kind = 'hls',
		tracks = [],
		startAt = 0,
		onprogress,
		onended
	}: {
		src: string;
		fallback?: string;
		poster?: string;
		title?: string;
		/** 'mp4' plays natively; 'hls' goes through hls.js. */
		kind?: 'hls' | 'mp4';
		tracks?: { label: string; lang: string; url: string; default?: boolean }[];
		startAt?: number;
		onprogress?: (time: number, duration: number, pct: number) => void;
		onended?: () => void;
	} = $props();

	let video: HTMLVideoElement | undefined = $state();
	let shell: HTMLDivElement | undefined = $state();
	let hls: Hls | null = null;

	let playing = $state(false);
	let waiting = $state(true);
	let current = $state(0);
	let duration = $state(0);
	let buffered = $state(0);
	let volume = $state(1);
	let muted = $state(false);
	let levels: { index: number; label: string }[] = $state([]);
	let level = $state(-1);
	let speed = $state(1);
	let menu = $state<'none' | 'quality' | 'speed' | 'subs'>('none');
	let controlsShown = $state(true);
	let hideTimer: ReturnType<typeof setTimeout> | null = null;
	let subs = $state<{ id: string; label: string; srclang: string; src: string }[]>([]);
	let subActive = $state(false);
	let error = $state('');

	// The demo stream is a public test asset; the original pipes its own HLS
	// through the provider bridge, and the player code is the same either way.
	const SUBTITLES = [{ id: 'en', label: 'English', srclang: 'en', src: '/subtitles/en.vtt' }];

	const startPlayback = async () => {
		if (!video) return;
		try {
			await video.play();
		} catch {
			// Browsers only allow an unmuted start after a gesture; fall back to a
			// muted start and let the viewer unmute, as the site does.
			video.muted = true;
			muted = true;
			try {
				await video.play();
			} catch {
				playing = false;
			}
		}
	};

	let usedFallback = false;

	function attach(url: string, mode: 'hls' | 'mp4' = kind) {
		if (!video) return;
		hls?.destroy();
		hls = null;
		if (mode === 'mp4') {
			video.src = url;
			video.addEventListener('loadedmetadata', () => void startPlayback(), { once: true });
			return;
		}
		hls = new Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 90 });
		hls.loadSource(url);
		hls.attachMedia(video);
		hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
			levels = data.levels.map((l, i) => ({
				index: i,
				label: l.height ? `${l.height}p` : `${Math.round((l.bitrate ?? 0) / 1000)}k`
			}));
			waiting = false;
			void startPlayback();
		});
		hls.on(Hls.Events.ERROR, (_e, data) => {
			if (!data.fatal) return;
			// A configured edge that is down must not kill playback: fall back to the
			// ladder that ships with the app, once.
			if (fallback && !usedFallback) {
				usedFallback = true;
				attach(fallback);
				return;
			}
			error = 'This stream could not be loaded.';
		});
		hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => (level = data.level));
	}

	onMount(() => {
		if (!video) return;
		subs = tracks.length
			? tracks.map((track, index) => ({
					id: `t${index}`,
					label: track.label,
					srclang: track.lang,
					src: track.url
				}))
			: SUBTITLES;
		if (kind === 'mp4') {
			attach(src, 'mp4');
		} else if (Hls.isSupported()) {
			attach(src);
		} else if (video.canPlayType('application/vnd.apple.mpegurl')) {
			video.src = src;
		}

		if (startAt > 0) video.currentTime = startAt;

		return () => hls?.destroy();
	});

	const fmt = (s: number) => {
		if (!Number.isFinite(s)) return '0:00';
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		const sec = Math.floor(s % 60);
		return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
	};

	const toggle = () => {
		if (!video) return;
		if (video.paused) void video.play();
		else video.pause();
	};

	const seek = (delta: number) => {
		if (!video) return;
		video.currentTime = Math.max(0, Math.min((video.duration || 0) - 0.2, video.currentTime + delta));
	};

	const setLevel = (index: number) => {
		level = index;
		if (hls) hls.currentLevel = index;
		menu = 'none';
	};

	const setSpeed = (value: number) => {
		speed = value;
		if (video) video.playbackRate = value;
		menu = 'none';
	};

	let subIndex = $state(0);

	const toggleSubs = () => pickSub(subActive ? -1 : subIndex);

	const pickSub = (index: number) => {
		if (!video) return;
		subActive = index >= 0;
		if (index >= 0) subIndex = index;
		for (let i = 0; i < video.textTracks.length; i++) {
			video.textTracks[i].mode = subActive && i === index ? 'showing' : 'disabled';
		}
		menu = 'none';
	};

	async function fullscreen() {
		if (!shell) return;
		if (document.fullscreenElement) await document.exitFullscreen();
		else await shell.requestFullscreen().catch(() => {});
	}

	async function pip() {
		if (!video) return;
		if (document.pictureInPictureElement) await document.exitPictureInPicture();
		else await video.requestPictureInPicture().catch(() => {});
	}

	function bump() {
		controlsShown = true;
		if (hideTimer) clearTimeout(hideTimer);
		hideTimer = setTimeout(() => {
			if (playing) controlsShown = false;
		}, 2600);
	}

	function onKey(e: KeyboardEvent) {
		const tag = (e.target as HTMLElement)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA') return;
		switch (e.key.toLowerCase()) {
			case ' ':
			case 'k':
				e.preventDefault();
				toggle();
				break;
			case 'arrowright':
			case 'l':
				seek(5);
				break;
			case 'arrowleft':
			case 'j':
				seek(-5);
				break;
			case 'f':
				void fullscreen();
				break;
			case 'm':
				if (video) video.muted = !video.muted;
				break;
			case 'c':
				toggleSubs();
				break;
			case 'p':
				void pip();
				break;
			case 'arrowup':
				if (video) video.volume = Math.min(1, video.volume + 0.05);
				break;
			case 'arrowdown':
				if (video) video.volume = Math.max(0, video.volume - 0.05);
				break;
		}
		bump();
	}

	const skipIntro = () => {
		if (video) video.currentTime = Math.min(90, (video.duration || 0) * 0.1);
	};
</script>

<svelte:window onkeydown={onKey} />

<div
	bind:this={shell}
	class="group relative aspect-video w-full overflow-hidden rounded-xl border border-white/5 bg-black"
	role="region"
	aria-label="Video player"
	onmousemove={bump}
	onmouseleave={() => (controlsShown = false)}
>
	<video
		bind:this={video}
		{poster}
		class="h-full w-full bg-black object-contain"
		preload="metadata"
		playsinline
		onplay={() => (playing = true)}
		onpause={() => (playing = false)}
		onwaiting={() => (waiting = true)}
		onplaying={() => (waiting = false)}
		ontimeupdate={() => {
			if (!video) return;
			current = video.currentTime;
			duration = video.duration || 0;
			buffered = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0;
			onprogress?.(current, duration, duration ? (current / duration) * 100 : 0);
		}}
		onvolumechange={() => {
			if (!video) return;
			volume = video.volume;
			muted = video.muted;
		}}
		onended={() => onended?.()}
	>
		{#each subs as sub, index}
			<track kind="subtitles" srclang={sub.srclang} label={sub.label} src={sub.src} default={index === 0 && subActive} />
		{/each}
	</video>

	{#if waiting && !error}
		<div class="pointer-events-none absolute inset-0 grid place-items-center">
			<svg class="size-10 animate-spin text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>
		</div>
	{/if}

	{#if error}
		<div class="absolute inset-0 grid place-items-center bg-black/80 text-center">
			<div>
				<p class="text-sm font-semibold text-white">{error}</p>
				<p class="mt-1 text-xs text-zinc-500">Try another server from the list below.</p>
			</div>
		</div>
	{/if}

	{#if !playing && !waiting && !error}
		<button class="absolute inset-0 grid place-items-center bg-black/30" onclick={toggle} aria-label="Play {title}">
			<span class="grid size-16 place-items-center rounded-full bg-primary text-black shadow-2xl transition-transform hover:scale-105">
				<svg viewBox="0 0 24 24" fill="currentColor" class="size-7" aria-hidden="true"><use href="#pr-icon-play"></use></svg>
			</span>
		</button>
	{/if}

	{#if current > 5 && current < 100}
		<button
			class="absolute right-4 bottom-20 z-20 rounded border border-white/20 bg-black/70 px-3 py-1.5 text-xs font-bold tracking-widest text-white uppercase backdrop-blur transition-colors hover:bg-black/90"
			onclick={skipIntro}
		>
			Skip intro
		</button>
	{/if}

	<div
		class="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 pt-8 pb-2 transition-opacity duration-200 {controlsShown || !playing
			? 'opacity-100'
			: 'pointer-events-none opacity-0'}"
	>
		<label class="group/seek relative mb-2 block h-1 w-full cursor-pointer rounded bg-white/20" aria-label="Seek">
			<div class="absolute inset-y-0 left-0 rounded bg-white/30" style="width:{duration ? (buffered / duration) * 100 : 0}%"></div>
			<div class="absolute inset-y-0 left-0 rounded bg-primary" style="width:{duration ? (current / duration) * 100 : 0}%"></div>
			<input
				type="range"
				min="0"
				max={duration || 0}
				step="0.1"
				value={current}
				class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
				oninput={(e) => {
					if (video) video.currentTime = Number(e.currentTarget.value);
				}}
			/>
		</label>

		<div class="flex items-center gap-2 text-white">
			<button class="rounded p-1.5 transition-colors hover:bg-white/10" onclick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
				{#if playing}
					<svg viewBox="0 0 24 24" fill="currentColor" class="size-5" aria-hidden="true"><use href="#pr-icon-pause"></use></svg>
				{:else}
					<svg viewBox="0 0 24 24" fill="currentColor" class="size-5" aria-hidden="true"><use href="#pr-icon-play"></use></svg>
				{/if}
			</button>

			<button class="rounded p-1.5 transition-colors hover:bg-white/10" onclick={() => { if (video) video.muted = !video.muted; }} aria-label={muted ? 'Unmute' : 'Mute'}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true">
					<use href={muted || volume === 0 ? '#pr-icon-volume-x' : '#pr-icon-volume'}></use>
				</svg>
			</button>

			<input
				type="range"
				min="0"
				max="1"
				step="0.01"
				value={muted ? 0 : volume}
				class="hidden h-1 w-20 cursor-pointer accent-primary sm:block"
				aria-label="Volume"
				oninput={(e) => {
					if (!video) return;
					video.volume = Number(e.currentTarget.value);
					video.muted = Number(e.currentTarget.value) === 0;
				}}
			/>

			<span class="ml-1 text-xs tabular-nums text-zinc-300">{fmt(current)} / {fmt(duration)}</span>

			<div class="ml-auto flex items-center gap-1">
				<div class="relative">
					<button
						class="rounded p-1.5 transition-colors hover:bg-white/10 {menu === 'subs' ? 'bg-white/10' : ''}"
						onclick={() => (menu = menu === 'subs' ? 'none' : 'subs')}
						aria-label="Subtitles"
						aria-expanded={menu === 'subs'}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><use href="#pr-icon-subtitles"></use></svg>
					</button>
					{#if menu === 'subs'}
						<div class="absolute right-0 bottom-10 w-40 overflow-hidden rounded-lg border border-white/10 bg-black/95 py-1 text-xs shadow-2xl">
							{#each subs.slice(0, 8) as sub, index}
								<button
									class="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-white/10"
									onclick={() => pickSub(index)}
								>
									<span class="truncate">{sub.label}</span>
									{#if subActive && subIndex === index}<span class="text-primary">✓</span>{/if}
								</button>
							{/each}
							<button class="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10" onclick={() => pickSub(-1)}>
								<span>Off</span>
								{#if !subActive}<span class="text-primary">✓</span>{/if}
							</button>
						</div>
					{/if}
				</div>

				<div class="relative">
					<button
						class="rounded p-1.5 transition-colors hover:bg-white/10 {menu === 'quality' ? 'bg-white/10' : ''}"
						onclick={() => (menu = menu === 'quality' ? 'none' : 'quality')}
						aria-label="Quality"
						aria-expanded={menu === 'quality'}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><use href="#pr-icon-settings"></use></svg>
					</button>
					{#if menu === 'quality'}
						<div class="absolute right-0 bottom-10 w-32 overflow-hidden rounded-lg border border-white/10 bg-black/95 py-1 text-xs shadow-2xl">
							<button class="flex w-full items-center justify-between px-3 py-1.5 hover:bg-white/10" onclick={() => setLevel(-1)}>
								Auto {#if level === -1}<span class="text-primary">✓</span>{/if}
							</button>
							{#each levels as l}
								<button class="flex w-full items-center justify-between px-3 py-1.5 hover:bg-white/10" onclick={() => setLevel(l.index)}>
									{l.label} {#if level === l.index}<span class="text-primary">✓</span>{/if}
								</button>
							{/each}
						</div>
					{/if}
				</div>

				<div class="relative">
					<button
						class="rounded px-1.5 py-1 text-[11px] font-bold transition-colors hover:bg-white/10"
						onclick={() => (menu = menu === 'speed' ? 'none' : 'speed')}
						aria-label="Playback speed"
						aria-expanded={menu === 'speed'}
					>
						{speed}×
					</button>
					{#if menu === 'speed'}
						<div class="absolute right-0 bottom-10 w-24 overflow-hidden rounded-lg border border-white/10 bg-black/95 py-1 text-xs shadow-2xl">
							{#each [0.5, 0.75, 1, 1.25, 1.5, 2] as s}
								<button class="flex w-full items-center justify-between px-3 py-1.5 hover:bg-white/10" onclick={() => setSpeed(s)}>
									{s}× {#if speed === s}<span class="text-primary">✓</span>{/if}
								</button>
							{/each}
						</div>
					{/if}
				</div>

				<button class="hidden rounded p-1.5 transition-colors hover:bg-white/10 sm:block" onclick={pip} aria-label="Picture in picture">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><use href="#pr-icon-pip"></use></svg>
				</button>

				<button class="rounded p-1.5 transition-colors hover:bg-white/10" onclick={fullscreen} aria-label="Fullscreen">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><use href="#pr-icon-maximize"></use></svg>
				</button>
			</div>
		</div>
	</div>
</div>
