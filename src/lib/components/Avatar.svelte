<script lang="ts">
	import { DEFAULT_AVATAR } from '$lib/avatar';
	import { FRAME_ART } from '$lib/cosmetics';

	let {
		src = '',
		name = '',
		size = 40,
		class: klass = '',
		alt = '',
		fallback = DEFAULT_AVATAR,
		frame = '',
		eager = false
	}: {
		src?: string;
		name?: string;
		size?: number;
		class?: string;
		alt?: string;
		fallback?: string;
		frame?: string | null;
		/** Only the header picture is above the fold on every page; the rest can wait. */
		eager?: boolean;
	} = $props();

	const frameArt = $derived(FRAME_ART[frame ?? ''] ?? '');

	const initial = $derived((name || '?').trim().charAt(0).toUpperCase() || '?');
	const px = $derived(`${size * 0.42}px`);
	// A member without a picture still needs a face: the mascot stands in, and the
	// initial only appears if that image itself fails.
	const resolved = $derived(src?.trim() ? src : fallback);
	let failed = $state(false);
</script>

<span class="relative inline-grid size-full place-items-center">
	{#if resolved && !failed}
		<img
			src={resolved}
			{alt}
			class="size-full rounded-full object-cover {klass}"
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
			onerror={() => (failed = true)}
		/>
	{:else}
		<span
			class="grid size-full place-items-center rounded-full bg-gradient-to-br from-primary/25 to-primary/5 font-black uppercase text-primary {klass}"
			style="font-size:{px}"
			aria-hidden="true">{initial}</span
		>
	{/if}
	{#if frameArt}
		<img
			class="avatar-frame-art"
			src={frameArt}
			alt=""
			aria-hidden="true"
			loading={eager ? 'eager' : 'lazy'}
		/>
	{/if}
</span>

<style>
	/* Frames sit outside the picture crop, matching the profile header's inset. */
	.avatar-frame-art {
		position: absolute;
		inset: -18%;
		width: 136%;
		height: 136%;
		object-fit: contain;
		pointer-events: none;
	}
</style>
