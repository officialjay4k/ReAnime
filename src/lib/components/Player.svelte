<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import type Hls from 'hls.js';
	import type Artplayer from 'artplayer';
	import type { Setting, SettingOption } from 'artplayer';
	import CHROME_SKIN from '$lib/styles/player-chrome.css?raw';

	let {
		src,
		fallback = '',
		resolveFresh,
		poster = '',
		title = '',
		kind = 'hls',
		tracks = [],
		startAt = 0,
		onprogress,
		onended,
		onstall,
		onnext,
		onprev,
		ontheater,
		forceSubs = false,
		autoPlay = true,
		skipIntro = false,
		skipOutro = false,
		hasNext = false,
		intro = null,
		outro = null,
		thumbnails = '',
		chapters = []
	}: {
		src: string;
		fallback?: string;
		resolveFresh?: () => Promise<string | null>;
		poster?: string;
		title?: string;
		/** 'mp4' plays natively; 'hls' goes through hls.js. */
		kind?: 'hls' | 'mp4';
		tracks?: { label: string; lang: string; url: string; default?: boolean }[];
		startAt?: number;
		onprogress?: (time: number, duration: number, pct: number) => void;
		onended?: () => void;
		/** The source answered but never produced a frame; the page owns the next server. */
		onstall?: () => void;
		onnext?: () => void;
		onprev?: () => void;
		ontheater?: () => void;
		/** Hard-sub servers have no separate caption track: captions start on. */
		forceSubs?: boolean;
		/** Device preference: start playing once the manifest is ready. */
		autoPlay?: boolean;
		/** Device preferences: seek past the intro, jump ahead at the outro. */
		skipIntro?: boolean;
		skipOutro?: boolean;
		hasNext?: boolean;
		/** Measured intro and outro spans; the heuristic fills in when absent. */
		intro?: { start: number; end: number } | null;
		outro?: { start: number; end: number } | null;
		/** Seek-preview sprite sheet, same shape the reference player receives. */
		thumbnails?: string;
		/** Chapter marks on the timeline, intro and outro included. */
		chapters?: { start: number; end: number; title: string }[];
	} = $props();

	// Upstream hands playback to a third-party iframe; the clone runs its own
	// player, themed with the site's accent so the chrome reads as one piece.
	function mountChromeSkin() {
		if (document.getElementById('player-chrome-skin')) return;
		const style = document.createElement('style');
		style.id = 'player-chrome-skin';
		style.textContent = CHROME_SKIN;
		document.head.appendChild(style);
	}

	const THEME = '#23ade5';
	// The marker heuristic the overlays have always used: an intro inside the
	// first 85 seconds, an outro inside the last 85.
	const INTRO_END = 85;
	const OUTRO_TAIL = 85;
	const ICON = {
		subtitle:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 14H5V6h14v12ZM7 15h4v-1.5H9.5v-3H11V9H7v6Zm6 0h4v-1.5h-2.5v-3H17V9h-4v6Z"/></svg>',
		backward:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-80q-75 0-140.5-28.5t-114-77q-48.5-48.5-77-114T120-440h80q0 117 81.5 198.5T480-160q117 0 198.5-81.5T760-440q0-117-81.5-198.5T480-720h-6l62 62-56 58-160-160 160-160 56 58-62 62h6q75 0 140.5 28.5t114 77q48.5 48.5 77 114T840-440q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-80ZM360-320v-180h-60v-60h120v240h-60Zm140 0q-17 0-28.5-11.5T460-360v-160q0-17 11.5-28.5T500-560h80q17 0 28.5 11.5T620-520v160q0 17-11.5 28.5T580-320h-80Zm20-60h40v-120h-40v120Z"></path></svg>',
		forward:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M360-320v-180h-60v-60h120v240h-60Zm140 0q-17 0-28.5-11.5T460-360v-160q0-17 11.5-28.5T500-560h80q17 0 28.5 11.5T620-520v160q0 17-11.5 28.5T580-320h-80Zm20-60h40v-120h-40v120ZM480-80q-75 0-140.5-28.5t-114-77q-48.5-48.5-77-114T120-440q0-75 28.5-140.5t77-114q48.5-48.5 114-77T480-800h6l-62-62 56-58 160 160-160 160-56-58 62-62h-6q-117 0-198.5 81.5T200-440q0 117 81.5 198.5T480-160q117 0 198.5-81.5T760-440h80q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-80q-75 0-140.5-28.5Z"></path></svg>',
		forward85:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M300-560h140v240H300V-560ZM340-460h60v-60h-60v60ZM340-360h60v-60h-60v60ZM480-560h140v40h-100v80h100v120H480v-40h100v-40H480v-160ZM339.5-108.5q-65.5-28.5-114-77t-77-114Q120-365 120-440t28.5-140.5q28.5-65.5 77-114t114-77Q405-800 480-800h6l-62-62 56-58 160 160-160 160-56-58 62-62h-6q-117 0-198.5 81.5T200-440q0 117 81.5 198.5T480-160q117 0 198.5-81.5T760-440h80q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-80q-75 0-140.5-28.5Z"></path></svg>',
		screenshot:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-260q75 0 127.5-52.5T660-440q0-75-52.5-127.5T480-620q-75 0-127.5 52.5T300-440q0 75 52.5 127.5T480-260Zm0-80q-42 0-71-29t-29-71q0-42 29-71t71-29q42 0 71 29t29 71q0 42-29 71t-71 29ZM160-120q-33 0-56.5-23.5T80-200v-480q0-33 23.5-56.5T160-760h126l74-80h240l74 80h126q33 0 56.5 23.5T880-680v480q0 33-23.5 56.5T800-120H160Zm0-80h640v-480H638l-73-80H395l-73 80H160v480Zm320-240Z"></path></svg>',
		setting:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="m370-80-16-128q-13-5-24.5-12T307-235l-119 50L78-375l103-78q-1-7-1-13.5v-27q0-6.5 1-13.5L78-585l110-190 119 50q11-8 23-15t24-12l16-128h220l16 128q13 5 24.5 12t22.5 15l119-50 110 190-103 78q1 7 1 13.5v27q0 6.5-2 13.5l103 78-110 190-118-50q-11 8-23 15t-24 12L590-80H370Zm70-80h79l14-106q31-8 57.5-23.5T639-327l99 41 39-68-86-65q5-14 7-29.5t2-31.5q0-16-2-31.5t-7-29.5l86-65-39-68-99 42q-22-23-48.5-38.5T533-694l-13-106h-79l-14 106q-31 8-57.5 23.5T321-633l-99-41-39 68 86 64q-5 15-7 30t-2 32q0 16 2 31t7 30l-86 65 39 68 99-42q22 23 48.5 38.5T427-266l13 106Zm42-180q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Zm-2-140Z"></path></svg>',
		pip: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm0 0v-480 480Zm280-40h320v-240H440v240Zm80-80v-80h160v80H520Z"></path></svg>',
		play: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>',
		pause:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"></path></svg>',
		fullscreen:
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor"><path d="M625.778 256H768v142.222h113.778v-256h-256ZM256 398.222V256h142.222V142.222h-256v256Zm512 227.556V768H625.778v113.778h256v-256ZM398.222 768H256V625.778H142.222v256h256Z"></path></svg>'
	};

	let shell: HTMLDivElement | undefined = $state();
	let subToast: HTMLDivElement | undefined = $state();
	let art: Artplayer | null = null;
	let hls: Hls | null = null;
	let stallTimer: ReturnType<typeof setTimeout> | null = null;

	/**
	 * Imperative hooks for a watch party: the host drives, everyone else is moved
	 * to where the room says playback is. Nothing else in the app seeks the player
	 * from outside, so these stay deliberately narrow.
	 */
	export function seekTo(seconds: number) {
		if (!art || !Number.isFinite(seconds)) return;
		art.currentTime = Math.max(0, Math.min(art.duration || seconds, seconds));
	}
	export function play() {
		void art?.play?.();
	}
	export function pause() {
		art?.pause?.();
	}
	export function currentTime(): number {
		return art?.currentTime ?? 0;
	}
	export function isPlaying(): boolean {
		return art?.playing ?? false;
	}
	/** Followers close a small gap by easing the rate rather than seeking. */
	export function setRate(value: number) {
		if (art) art.playbackRate = Math.min(2, Math.max(0.5, value));
	}
	export function rate(): number {
		return art?.playbackRate ?? 1;
	}
	export function duration(): number {
		return art?.duration ?? 0;
	}
	let usedFallback = false;
	let usedRefresh = false;
	let playerGeneration = 0;
	let boost: { ctx: AudioContext; gain: GainNode } | null = null;

	let hlsModule: Promise<typeof Hls> | null = null;
	const loadHls = () => (hlsModule ??= import('hls.js').then((m) => m.default));

	const fmt = (n: number) => (Number.isFinite(n) ? n : 0);

	// Menu order follows the reference player: quality first, then subtitle controls,
	// then audio tracks, then speed.
	const settingEntries = (
		levels: { html: string; value: number }[],
		audio: { html: string; value: number }[]
	) => {
		const entries: Setting[] = [];
		if (levels.length) {
			entries.push({
				name: 'Quality',
				html: 'Quality',
				tooltip: 'Auto',
				selector: [{ html: 'Auto', value: -1, default: true }, ...levels],
				onSelect(item: SettingOption) {
					if (hls) hls.currentLevel = Number(item.value);
					return item.html;
				}
			} as Setting);
		}
		entries.push({
			name: 'Subtitles',
			html: 'Subtitles',
			tooltip: tracks.length ? tracks[0].label || 'English' : 'Off',
			selector: [
				{ html: 'Off', value: '' },
				...tracks.map((track, index) => ({
					html: `${track.label || 'English'} (Track ${index + 1})`,
					value: track.url
				}))
			],
			onSelect(item: SettingOption) {
				switchSubtitle(String(item.value ?? ''), item.html);
				return item.html;
			}
		} as Setting);
		entries.push({
			name: 'Subtitle Size',
			html: 'Subtitle Size',
			tooltip: '100%',
			selector: [50, 75, 100, 125, 150].map((size) => ({
				html: `${size}%`,
				value: size,
				default: size === 100
			})),
			onSelect(item: SettingOption) {
				shell?.style.setProperty(
					'--art-subtitle-font-size',
					`${(20 * Number(item.value)) / 100}px`
				);
				return item.html;
			}
		} as Setting);
		entries.push({
			name: 'Subtitle Quality',
			html: 'Subtitle Quality',
			tooltip: 'Auto',
			selector: [
				{ html: 'Auto', value: 'auto', default: true },
				{ html: 'High', value: 'high' },
				{ html: 'Low', value: 'low' }
			],
			onSelect(item: SettingOption) {
				const shadow =
					item.value === 'high'
						? '0 0 2px #000, 0 2px 4px #000'
						: item.value === 'low'
							? 'none'
							: '0 0 2px #000';
				shell?.style.setProperty('--art-subtitle-shadow', shadow);
				return item.html;
			}
		} as Setting);
		if (audio.length > 1) {
			entries.push({
				name: 'Audio Tracks',
				html: 'Audio Tracks',
				tooltip: audio[0].html,
				selector: audio.map((track, index) => ({ ...track, default: index === 0 })),
				onSelect(item: SettingOption) {
					if (hls) hls.audioTrack = Number(item.value);
					return item.html;
				}
			} as Setting);
		}
		entries.push({
			name: 'Subtitle Timing',
			html: 'Subtitle Timing',
			tooltip: '0.0s',
			selector: [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].map((offset) => ({
				html: `${offset.toFixed(1)}s`,
				value: offset,
				default: offset === 0
			})),
			onSelect(item: SettingOption) {
				if (art) art.subtitleOffset = Number(item.value);
				return item.html;
			}
		} as Setting);
		entries.push({
			name: 'Volume Boost',
			html: 'Volume Boost',
			tooltip: 'Off',
			selector: [
				{ html: 'Off', value: 0, default: true },
				{ html: '100%', value: 1 },
				{ html: '200%', value: 2 },
				{ html: '300%', value: 3 }
			],
			onSelect(item: SettingOption) {
				setBoost(Number(item.value));
				return item.html;
			}
		} as Setting);
		entries.push({
			name: 'Playback Speed',
			html: 'Playback Speed',
			tooltip: 'Normal',
			selector: [
				{ html: 'Normal', value: 1, default: true },
				{ html: '0.5x', value: 0.5 },
				{ html: '0.75x', value: 0.75 },
				{ html: '1.25x', value: 1.25 },
				{ html: '1.5x', value: 1.5 },
				{ html: '2x', value: 2 }
			],
			onSelect(item: SettingOption) {
				if (art) art.playbackRate = Number(item.value);
				return item.html;
			}
		} as Setting);
		return entries;
	};
	const applySettings = (
		target: Artplayer,
		levels: { html: string; value: number }[],
		audio: { html: string; value: number }[]
	) => {
		for (const name of [
			'Quality',
			'Subtitles',
			'Subtitle Size',
			'Subtitle Quality',
			'Audio Tracks',
			'Subtitle Timing',
			'Volume Boost',
			'Playback Speed'
		])
			try {
				target.setting.remove(name);
			} catch {
				// The base set has no Quality entry until a manifest lists levels.
			}
		for (const entry of settingEntries(levels, audio)) target.setting.add(entry);
	};

	let carryTime = 0;
	let carryPlaying = false;

	// Playback starts with sound, like the reference player: only a viewer who muted
	// last time gets a muted start.
	const VOLUME_KEY = 'reanime:volume';
	const MUTED_KEY = 'reanime:muted';
	const storedVolume = (): number => {
		try {
			const raw = Number(localStorage.getItem(VOLUME_KEY));
			return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : 1;
		} catch {
			return 1;
		}
	};
	const storedMuted = (): boolean => {
		try {
			return localStorage.getItem(MUTED_KEY) === '1';
		} catch {
			return false;
		}
	};

	// Measured spans win; the heuristic covers episodes no skip-time source knows.
	const introRange = (): { start: number; end: number } | null => {
		if (intro) return intro;
		const total = art?.duration ?? 0;
		return total > INTRO_END + 60 ? { start: 0, end: INTRO_END } : null;
	};
	const outroRange = (): { start: number; end: number } | null => {
		if (outro) return outro;
		const total = art?.duration ?? 0;
		return total > 120 ? { start: Math.max(0, total - OUTRO_TAIL), end: total } : null;
	};

	/** Chapter marks for the timeline, shaped like the reference player's. */
	const chapterMarks = (): { start: number; end: number; title: string }[] => {
		if (chapters?.length) return chapters;
		const total = art?.duration ?? 0;
		const introSpan = introRange();
		const outroSpan = outroRange();
		const marks: { start: number; end: number; title: string }[] = [];
		if (introSpan) {
			if (introSpan.start > 0) marks.push({ start: 0, end: introSpan.start, title: 'Intro' });
			marks.push({ start: introSpan.start, end: introSpan.end, title: 'Opening' });
		}
		const bodyStart = introSpan?.end ?? 0;
		const bodyEnd = outroSpan?.start ?? total;
		if (bodyEnd > bodyStart) marks.push({ start: bodyStart, end: bodyEnd, title: 'Episode' });
		if (outroSpan) {
			marks.push({ start: outroSpan.start, end: outroSpan.end, title: 'Ending' });
			if (total > outroSpan.end) marks.push({ start: outroSpan.end, end: total, title: 'Preview' });
		}
		return marks;
	};

	/** The subtitle control opens the same menu the settings gear carries. */
	// The reference player trims its bar to transport controls on phones, so the
	// extra menus are dropped there too. Inline priority is needed: the skin's own
	// control rules outrank a stylesheet-level display declaration.
	const MOBILE_HIDDEN = ['quality', 'subtitle', 'screenshot', 'setting', 'pip'];
	// The skin labels its controls with aria-label on plain divs, which ARIA
	// forbids; the controls do act as buttons, so say so and let the keyboard
	// reach them. The selector lists scroll, so they need a tab stop too.
	const controlWatch: { observer: MutationObserver | null } = { observer: null };

	const makeControlsReachable = (): void => {
		if (!shell) return;
		for (const node of shell.querySelectorAll<HTMLElement>('.art-control[aria-label]')) {
			if (node.dataset.roleFixed) continue;
			node.dataset.roleFixed = '1';
			node.setAttribute('role', 'button');
			if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '0');
			node.addEventListener('keydown', (event) => {
				if (event.key !== 'Enter' && event.key !== ' ') return;
				event.preventDefault();
				node.click();
			});
		}
		// The icon inside a control repeats the control's label, so drop it there.
		for (const icon of shell.querySelectorAll<HTMLElement>('.art-icon[aria-label]')) {
			icon.removeAttribute('aria-label');
		}
		for (const list of document.querySelectorAll<HTMLElement>('.art-selector-list')) {
			if (list.dataset.roleFixed) continue;
			list.dataset.roleFixed = '1';
			list.setAttribute('tabindex', '0');
		}
	};

	const syncControlVisibility = (): void => {
		if (!shell) return;
		const hide = window.innerWidth <= 768;
		for (const name of MOBILE_HIDDEN)
			for (const node of shell.querySelectorAll<HTMLElement>(`.art-control-${name}`))
				node.style.setProperty('display', hide ? 'none' : '', hide ? 'important' : '');
	};

	const openSubtitleMenu = (): void => {
		if (!art) return;
		art.setting.show = true;
		setTimeout(() => {
			document.querySelector<HTMLElement>('.art-setting-item[data-name="Subtitles"]')?.click();
		}, 60);
	};

	function playM3u8(this: Artplayer, video: HTMLVideoElement, url: string, player: Artplayer) {
		hls?.destroy();
		const generation = playerGeneration;
		// hls.js is ~600 KB; the shell and the poster should paint before it lands.
		loadHls()
			.then((HlsCtor) => {
				if (generation !== playerGeneration) return;
				const engine = new HlsCtor({
					enableWorker: true,
					lowLatencyMode: false,
					backBufferLength: 90
				});
				hls = engine;
				engine.loadSource(url);
				engine.attachMedia(video);
				engine.on(HlsCtor.Events.MANIFEST_PARSED, (_e, data) => {
					const levels = data.levels.map((l, index) => ({
						html: l.height ? `${l.height}p` : `${Math.round((l.bitrate ?? 0) / 1000)}k`,
						value: index
					}));
					const audio = (data.audioTracks ?? []).map((track: any, index: number) => ({
						html: track.name || track.lang || `Track ${index + 1}`,
						value: index
					}));
					applySettings(player, levels, audio);
					if (levels.length)
						player.controls.update({
							name: 'quality',
							html: 'Auto',
							selector: [{ html: 'Auto', value: -1, default: true }, ...levels]
						});
					syncControlVisibility();
				});
				engine.on(HlsCtor.Events.ERROR, (_e, data) => {
					if (!data.fatal) return;
					// A configured edge that is down must not kill playback: fall back to the
					// ladder that ships with the app, once.
					if (fallback && !usedFallback) {
						usedFallback = true;
						player.switchUrl(fallback);
						return;
					}
					// Last resort: the provider link may simply have aged out.
					if (resolveFresh && !usedRefresh) {
						usedRefresh = true;
						void resolveFresh().then((url) => {
							if (url) player.switchUrl(url);
							else player.notice.show = 'This stream could not be loaded.';
						});
						return;
					}
					player.notice.show = 'This stream could not be loaded.';
				});
			})
			.catch(() => {
				player.notice.show = 'This stream could not be loaded.';
			});
	}

	function switchSubtitle(url: string, label = 'English') {
		if (!art) return;
		if (!url) {
			art.subtitle.show = false;
			return;
		}
		if (subToast) subToast.style.display = 'flex';
		art.subtitle.show = true;
		// The caption fetch has no deadline of its own, and a host that never answers
		// would keep the toast up for as long as the tab is open.
		const hideToast = () => {
			if (subToast) subToast.style.display = 'none';
		};
		const deadline = setTimeout(() => {
			hideToast();
			if (art) art.notice.show = 'That subtitle track did not load in time.';
		}, 8_000);
		void art.subtitle
			.switch(url, { name: label, type: 'vtt', escape: false })
			.catch(() => {
				if (art) art.notice.show = 'That subtitle track did not load.';
			})
			.finally(() => {
				clearTimeout(deadline);
				hideToast();
			});
	}

	function setBoost(multiplier: number) {
		if (!art || multiplier === 0) {
			if (boost) boost.gain.gain.value = 1;
			return;
		}
		try {
			if (!boost) {
				const ctx = new AudioContext();
				const source = ctx.createMediaElementSource(art.video);
				const gain = ctx.createGain();
				source.connect(gain).connect(ctx.destination);
				boost = { ctx, gain };
			}
			void boost.ctx.resume();
			boost.gain.gain.value = multiplier;
		} catch {
			art.notice.show = 'Volume boost is not available in this browser.';
		}
	}

	// The shortcut sheet is the contract: every key it lists has to work without
	// first clicking the player, so the handler sits on window in the capture phase
	// and swallows the keys Artplayer binds to the element itself.
	const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
	const FRAME = 1 / 30;

	function onWindowKeydown(event: KeyboardEvent) {
		if (!art || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
		if (event.key === ' ') event.preventDefault();

		const seek = (delta: number) => {
			const duration = art?.duration ?? 0;
			if (art && duration)
				art.currentTime = Math.min(duration, Math.max(0, art.currentTime + delta));
		};
		const volume = (delta: number) => {
			if (!art) return;
			if (art.muted && delta > 0) art.muted = false;
			art.volume = Math.min(1, Math.max(0, Number((art.volume + delta).toFixed(2))));
		};
		const speed = (direction: number) => {
			if (!art) return;
			const index = SPEEDS.findIndex((value) => value >= art!.playbackRate - 0.001);
			const next = Math.min(SPEEDS.length - 1, Math.max(0, (index < 0 ? 2 : index) + direction));
			art.playbackRate = SPEEDS[next];
			art.notice.show = `${SPEEDS[next]}x`;
		};
		const step = (direction: number) => {
			if (!art) return;
			if (art.playing) art.pause();
			seek(direction * FRAME);
		};

		const key = event.key;
		let handled = true;
		switch (true) {
			case key === ' ' || key === 'k' || key === 'K':
				if (art.playing) art.pause();
				else void art.play();
				break;
			case key === 'ArrowLeft':
				seek(-5);
				break;
			case key === 'ArrowRight':
				seek(5);
				break;
			case key === 'j' || key === 'J':
				seek(-10);
				break;
			case key === 'l' || key === 'L':
				seek(10);
				break;
			case key === 'ArrowUp':
				volume(0.1);
				break;
			case key === 'ArrowDown':
				volume(-0.1);
				break;
			case key === 'm' || key === 'M':
				art.muted = !art.muted;
				break;
			case key === 'c' || key === 'C':
				art.subtitle.show = !art.subtitle.show;
				break;
			case key === '<' || key === ',':
				if (key === ',') step(-1);
				else speed(-1);
				break;
			case key === '>' || key === '.':
				if (key === '.') step(1);
				else speed(1);
				break;
			case key === 'f' || key === 'F':
				art.fullscreen = !art.fullscreen;
				break;
			case key === 't' || key === 'T':
				ontheater?.();
				break;
			case key === 'n' || key === 'N':
				onnext?.();
				break;
			case key === 'p' || key === 'P':
				onprev?.();
				break;
			case key === 'Home':
				art.currentTime = 0;
				break;
			case key === 'End':
				art.currentTime = art.duration;
				break;
			case /^[0-9]$/.test(key):
				art.currentTime = (Number(key) / 10) * art.duration;
				break;
			default:
				handled = false;
		}
		if (handled) {
			event.preventDefault();
			event.stopPropagation();
		}
	}

	onMount(() => {
		window.addEventListener('keydown', onWindowKeydown, true);
		return () => window.removeEventListener('keydown', onWindowKeydown, true);
	});

	// The route swaps episodes without a reload, so the player is rebuilt whenever
	// the source changes instead of being bound once at mount.
	$effect(() => {
		const source = src;
		const generation = ++playerGeneration;
		let disposed = false;
		// Auto-skip fires once per load, so scrubbing back into the intro does
		// not pull the viewer forward again.
		let skippedIntro = false;
		let skippedOutro = false;
		void (async () => {
			const [
				{ default: ArtplayerCtor },
				{ default: chapterPlugin },
				{ default: vttThumbnailPlugin }
			] = await Promise.all([
				import('artplayer'),
				import('artplayer-plugin-chapter'),
				import('artplayer-plugin-vtt-thumbnail')
			]);
			if (disposed || !shell || generation !== playerGeneration) return;

			art = new ArtplayerCtor({
				container: shell,
				url: source,
				poster,
				type: kind === 'mp4' ? 'mp4' : 'm3u8',
				theme: THEME,
				volume: storedVolume(),
				muted: storedMuted(),
				autoplay: autoPlay,
				autoSize: false,
				autoMini: false,
				loop: false,
				flip: false,
				playbackRate: false,
				aspectRatio: false,
				screenshot: true,
				setting: true,
				hotkey: true,
				pip: true,
				mutex: true,
				backdrop: true,
				fullscreen: true,
				fullscreenWeb: false,
				subtitleOffset: false,
				// ArtPlayer injects cue HTML itself; escaping would print the tags.
				subtitle: { escape: false },
				miniProgressBar: true,
				playsInline: true,
				lock: true,
				fastForward: true,
				airplay: false,
				lang: 'en',
				quality: [],
				settings: [],
				layers: [
					{
						name: 'skipIntro',
						html: '<button class="skip-button" type="button"><span class="skip-button-progress"></span><span class="skip-button-text">Skip Intro</span></button>',
						style: {
							position: 'absolute',
							left: '12px',
							bottom: '78px',
							display: 'none',
							pointerEvents: 'auto'
						},
						click: () => {
							const range = introRange();
							if (art && range) art.currentTime = Math.min(range.end, art.duration);
						}
					},
					{
						name: 'skipOutro',
						html: '<button class="skip-button" type="button"><span class="skip-button-progress"></span><span class="skip-button-text">Skip Outro</span></button>',
						style: {
							position: 'absolute',
							right: '12px',
							bottom: '78px',
							display: 'none',
							pointerEvents: 'auto'
						},
						click: () => {
							if (hasNext && onnext) onnext();
							else if (art) art.currentTime = art.duration;
						}
					}
				],
				customType: { m3u8: playM3u8 },
				plugins: [
					chapterPlugin({ chapters: chapterMarks() }),
					...(thumbnails ? [vttThumbnailPlugin({ vtt: thumbnails })] : [])
				],
				controls: [
					{
						name: 'quality',
						position: 'right',
						index: 10,
						html: 'Auto',
						style: { marginRight: '10px' },
						selector: [{ html: 'Auto', value: -1, default: true }],
						onSelect(item: unknown) {
							const choice = item as SettingOption;
							if (hls) hls.currentLevel = Number(choice.value);
							return choice.html;
						}
					},
					{
						name: 'backward',
						position: 'right',
						index: 5,
						html: ICON.backward,
						tooltip: 'Rewind 10s',
						click: () => {
							if (art) art.currentTime = Math.max(0, art.currentTime - 10);
						}
					},
					{
						name: 'forward',
						position: 'right',
						index: 6,
						html: ICON.forward,
						tooltip: 'Forward 10s',
						click: () => {
							if (art) art.currentTime = Math.min(art.duration, art.currentTime + 10);
						}
					},
					{
						name: 'playAndPauseCenter',
						position: 'left',
						index: 1,
						tooltip: 'Play',
						html: `<i class="art-icon art-icon-play">${ICON.play}</i><i class="art-icon art-icon-pause">${ICON.pause}</i>`,
						click: () => art?.toggle()
					},
					{
						name: 'subtitle',
						position: 'right',
						index: 7,
						html: ICON.subtitle,
						tooltip: 'Subtitles',
						click: () => openSubtitleMenu()
					}
				]
			});

			mountChromeSkin();

			syncControlVisibility();
			makeControlsReachable();
			// Menus build their option lists when they open, so keep watching.
			controlWatch.observer = new MutationObserver(() => makeControlsReachable());
			controlWatch.observer.observe(document.body, { childList: true, subtree: true });

			applySettings(art, [], []);
			art.on('ready', () => {
				if (!art) return;
				// Seek once the duration is known; a swapped source has no metadata at
				// ready, and seeking then is clamped back to zero.
				const resume = carryTime > 0 ? carryTime : startAt;
				const shouldPlay = carryPlaying || autoPlay;
				carryTime = 0;
				carryPlaying = false;
				if (resume > 0) {
					const seek = () => {
						if (!art || !Number.isFinite(art.duration) || art.duration <= 0) return false;
						if (resume >= art.duration - 5) return true;
						art.currentTime = resume;
						if (shouldPlay) void art.play().catch(() => {});
						return true;
					};
					if (!seek()) art.once('video:loadedmetadata', () => seek());
				}
				if (tracks.length) switchSubtitle(tracks[0].url, tracks[0].label);
				else if (!forceSubs) art.subtitle.show = false;
				// A blocked unmuted autoplay falls back to muted playback so the episode
				// still starts, and the volume control is one click away.
				if (autoPlay && !shouldPlay) {
					void art.play().catch(() => {
						if (!art) return;
						art.muted = true;
						void art.play().catch(() => {});
					});
				}

				const paintSkipProgress = () => {
					const t = art?.currentTime ?? 0;
					for (const [name, span] of [
						['skipIntro', introRange()],
						['skipOutro', outroRange()]
					] as const) {
						const fill = shell?.querySelector<HTMLElement>(
							`.art-layer-${name} .skip-button-progress`
						);
						if (!fill || !span || span.end <= span.start) continue;
						const pct = Math.min(1, Math.max(0, (t - span.start) / (span.end - span.start)));
						fill.style.width = `${(1 - pct) * 100}%`;
					}
				};
				art.on('video:timeupdate', paintSkipProgress);
				paintSkipProgress();
				art.on('video:volumechange', () => {
					if (!art) return;
					// The element is the answer, not the shell: a volume set on the video, or by the
					// browser, reaches the store even when art.volume has not caught up yet.
					const v = art.video;
					try {
						localStorage.setItem(VOLUME_KEY, String(v.volume));
						localStorage.setItem(MUTED_KEY, v.muted ? '1' : '0');
					} catch {
						/* private mode */
					}
				});
				// A source that stops delivering segments mid-episode leaves the player on its
				// spinner with nothing to say. After a dozen silent seconds the page is handed the
				// source so it can fail over and, if every row is dead, say so.
				let stallWatch: ReturnType<typeof setTimeout> | null = null;
				const clearStallWatch = () => {
					if (stallWatch) clearTimeout(stallWatch);
					stallWatch = null;
				};
				const armStallWatch = () => {
					if (stallWatch) return;
					const check = () => {
						stallWatch = null;
						// A backgrounded tab must not fail the viewer over to another server;
						// re-check shortly after it returns to the foreground instead.
						if (document.visibilityState === 'hidden') { armStallWatch(); return; }
						const v = art?.video;
						if (!v || v.paused || v.readyState >= 3) return;
						onstall?.();
					};
					stallWatch = setTimeout(check, 12000);
				};
				art.on('video:waiting', armStallWatch);
				art.on('video:stalled', armStallWatch);
				art.on('video:playing', clearStallWatch);
				art.on('video:canplay', clearStallWatch);
				art.on('video:pause', clearStallWatch);
				art.on('video:seeked', clearStallWatch);
			});

			art.on('video:timeupdate', () => {
				if (!art) return;
				const time = fmt(art.currentTime);
				const total = fmt(art.duration);
				onprogress?.(time, total, total ? (time / total) * 100 : 0);

				const introSpan = introRange();
				const outroSpan = outroRange();
				const inIntro = Boolean(introSpan && time > introSpan.start + 1 && time < introSpan.end);
				const inOutro = Boolean(outroSpan && time >= outroSpan.start && time < outroSpan.end);
				if (skipIntro && inIntro && !skippedIntro && introSpan) {
					skippedIntro = true;
					art.currentTime = introSpan.end;
				}
				if (skipOutro && inOutro && !skippedOutro) {
					skippedOutro = true;
					if (hasNext && onnext) onnext();
					else art.currentTime = total;
				}
				const intro = art.layers.skipIntro;
				const outro = art.layers.skipOutro;
				// The button stays available for as long as the span lasts, whether or not
				// auto-skip is armed, exactly like the reference player.
				if (intro) intro.style.display = inIntro ? 'block' : 'none';
				if (outro) outro.style.display = inOutro ? 'block' : 'none';
			});
			const syncCenterIcon = () => shell?.classList.toggle('is-playing', !!art?.playing);
			art.on('video:play', syncCenterIcon);
			art.on('video:pause', syncCenterIcon);
			art.on('video:ended', () => onended?.());

			art.hotkey.add('n', () => onnext?.());
			art.hotkey.add('p', () => onprev?.());
			art.hotkey.add('t', () => ontheater?.());

			// hls.js retries a dead segment host without ever declaring the load fatal, and
			// the viewer sits under the loading overlay the whole time. A source that has not
			// produced a frame after twelve seconds is treated as broken.
			const firstFrameCheck = () => {
				if (disposed || generation !== playerGeneration) return;
				const video = art?.video;
				if (video && video.readyState >= 2) return;
				// Paused on purpose, or hidden in a background tab: not a dead source.
				// A paused player that has no frame yet is a viewer who has not pressed
				// play, and failing over then only churns servers.
				if (!video || video.paused || document.visibilityState === 'hidden') {
					stallTimer = setTimeout(firstFrameCheck, 5000);
					return;
				}
				onstall?.();
			};
			stallTimer = setTimeout(firstFrameCheck, 12_000);
		})();

		return () => {
			if (stallTimer) {
				clearTimeout(stallTimer);
				stallTimer = null;
			}
			disposed = true;
			// A server or language swap rebuilds the player; keep the viewer where they
			// were instead of restarting the episode.
			if (art) {
				carryTime = art.currentTime || 0;
				carryPlaying = Boolean(art.playing);
			}
			hls?.destroy();
			hls = null;
			boost?.ctx.close().catch(() => {});
			boost = null;
			art?.destroy(false);
			art = null;
		};
	});

	$effect(() => {
		// Flipping Auto Play mid-episode should start it, not wait for a reload.
		if (autoPlay && art && !art.playing) void art.play().catch(() => {});
	});

	onDestroy(() => {
		controlWatch.observer?.disconnect();
		hls?.destroy();
		art?.destroy(false);
	});
</script>

<div class="player-shell h-full w-full" bind:this={shell}>
	<div class="subtitle-toast" bind:this={subToast} role="status" aria-live="polite">
		<span class="subtitle-toast-spinner" aria-hidden="true"></span>
		<span>Loading subtitles</span>
	</div>
</div>

<style>
	.player-shell {
		--art-subtitle-font-size: 20px;
		--art-subtitle-gap: 5px;
		--art-subtitle-bottom: 15px;
		--art-subtitle-border: #000;
		--art-subtitle-shadow: 0 0 2px #000;
		font-family: 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', Roboto, Arial, sans-serif;
	}

	.player-shell :global(.art-video-player) {
		height: 100%;
	}

	.player-shell :global(.art-control-playAndPauseCenter .art-icon-pause) {
		display: none;
	}

	.player-shell.is-playing :global(.art-control-playAndPauseCenter .art-icon-play) {
		display: none;
	}

	.player-shell.is-playing :global(.art-control-playAndPauseCenter .art-icon-pause) {
		display: block;
	}

	.player-shell :global(.art-subtitle) {
		text-shadow: var(--art-subtitle-shadow);
	}

	.player-shell :global(.sound-prompt) {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		border: 1px solid rgb(255 255 255 / 0.16);
		border-radius: 6px;
		background: rgb(0 0 0 / 0.72);
		padding: 0.4rem 0.7rem;
		font-size: 12px;
		font-weight: 600;
		color: #fff;
		cursor: pointer;
		backdrop-filter: blur(6px);
	}

	.player-shell :global(.sound-prompt svg) {
		height: 16px;
		width: 16px;
	}

	.subtitle-toast {
		position: absolute;
		top: 16px;
		left: 50%;
		z-index: 30;
		display: none;
		align-items: center;
		gap: 0.5rem;
		transform: translateX(-50%);
		border-radius: 999px;
		background: rgb(0 0 0 / 0.78);
		padding: 0.4rem 0.9rem;
		font-size: 12px;
		color: #fff;
		pointer-events: none;
	}

	.subtitle-toast-spinner {
		height: 12px;
		width: 12px;
		border-radius: 999px;
		border: 2px solid rgb(255 255 255 / 0.3);
		border-top-color: #23ade5;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
