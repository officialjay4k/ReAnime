<script lang="ts">
	import { FRAME_ART } from '$lib/cosmetics';

	let {
		src,
		alt = '',
		frame = '',
		size = 32,
		class: extra = ''
	}: { src?: string | null; alt?: string; frame?: string | null; size?: number; class?: string } = $props();

	const art = $derived(FRAME_ART[frame ?? ''] ?? '');
</script>

<span class="ua {extra}" style="--ua-size:{size}px" data-frame={frame || undefined}>
	<img class="ua-img" src={src || '/rover.jpg'} {alt} loading="lazy" />
	{#if art}
		<img class="ua-frame" src={art} alt="" aria-hidden="true" loading="lazy" />
	{/if}
</span>

<style>
	.ua {
		position: relative;
		display: inline-grid;
		place-items: center;
		flex: none;
		width: var(--ua-size);
		height: var(--ua-size);
	}
	.ua-img {
		width: 100%;
		height: 100%;
		border-radius: 999px;
		background: #27272a;
		object-fit: cover;
	}
	/* Frames are drawn wider than the avatar so their ring sits outside the crop,
	 * matching the profile header's 136% inset. */
	.ua-frame {
		position: absolute;
		inset: -18%;
		width: 136%;
		height: 136%;
		object-fit: contain;
		pointer-events: none;
	}
</style>
