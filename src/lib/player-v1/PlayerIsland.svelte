<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import type { PlayerV1Props } from './adapt';

	let {
		streamUrl,
		isMp4 = false,
		audio = 'sub',
		onAudioTracks,
		subtitles = [],
		intro = null,
		outro = null,
		thumbnails = '',
		autoPlay = true,
		autoSkip = false,
		autoNext = false,
		initialTime = 0,
		userId = undefined,
		maxHeight = undefined,
		poster = undefined,
		onProgress,
		onTimeUpdate,
		onEnded,
		onError,
		onstall,
		onPlaybackStateChange
	}: PlayerV1Props = $props();

	let host = $state<HTMLDivElement | null>(null);
	let stage = $state<HTMLDivElement | null>(null);
	type ReactRoot = { render: (node: unknown) => void; unmount: () => void };
	let root: ReactRoot | null = null;
	let stallTimer: ReturnType<typeof setTimeout> | null = null;
	let libs: {
		createElement: (type: unknown, props: Record<string, unknown>) => unknown;
		Player: unknown;
	} | null = null;
	// React refs the player writes into; plain objects satisfy the ref contract.
	const playerRef: { current: unknown } = { current: null };
	const fullscreenTargetRef: { current: unknown } = { current: null };

	function element(): unknown {
		if (!libs) return null;
		return libs.createElement(libs.Player, {
			streamUrl,
			isMp4,
			audio,
			onAudioTracks,
			subtitles,
			intro: intro ?? undefined,
			outro: outro ?? undefined,
			thumbnails: thumbnails || undefined,
			autoPlay,
			autoSkip,
			autoNext,
			pauseOnHidden: true,
			initialTime,
			userId,
			maxHeight,
			poster,
			onProgress,
			onTimeUpdate,
			onEnded,
			onError,
			onPlaybackStateChange,
			playerRef,
			fullscreenTargetRef
		});
	}

	// The island's libraries are three round trips in series after hydration. Starting them
	// when the chunk is evaluated overlaps them with the rest of hydration, and the module
	// loader hands the same modules back to `onMount` without a second fetch.
	const playerLibs = Promise.all([
		import('react'),
		import('react-dom/client'),
		import('./VideoPlayer')
	]);
	const stylesheets = Promise.all([import('./liquid.css'), import('./stream-glass.css')]);

	onMount(() => {
		let disposed = false;
		void (async () => {
			const [react, client, mod] = await playerLibs;
			await stylesheets;
			if (disposed || !host) return;
			fullscreenTargetRef.current = stage;
			libs = {
				createElement: react.createElement as never,
				Player: (mod as { default: unknown }).default
			};
			root = client.createRoot(host) as unknown as ReactRoot;
			root?.render(element());
			// The React player retries a dead segment host without ever declaring the load
			// fatal, so a source with no frame after twelve seconds is treated as broken.
			stallTimer = setTimeout(() => {
				if (disposed) return;
				const video = host?.querySelector('video');
				if (video && video.readyState >= 2) return;
				onstall?.();
			}, 12_000);
		})();
		return () => {
			disposed = true;
			if (stallTimer) clearTimeout(stallTimer);
			stallTimer = null;
			root?.unmount();
			root = null;
		};
	});

	// v1 keeps autoplay/auto-next/auto-skip in refs refreshed from props, so a
	// toggle while the player is mounted only needs a re-render, not a remount.
	$effect(() => {
		void [
			streamUrl,
			isMp4,
			audio,
			onAudioTracks,
			subtitles,
			intro,
			outro,
			thumbnails,
			autoPlay,
			autoSkip,
			autoNext,
			maxHeight,
			poster
		];
		if (root && libs) root.render(element());
	});

	onDestroy(() => {
		root?.unmount();
		root = null;
	});
</script>

<div bind:this={stage} class="player-v1 relative h-full w-full bg-black">
	<div bind:this={host} class="h-full w-full"></div>
</div>
