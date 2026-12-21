<script lang="ts">
	import { xmas } from '$lib/stores/xmas.svelte';
	import { SNOW_CAP } from '$lib/xmas-snow-cap';

	/**
	 * The snow cap the reference lays over a button in Christmas mode. The host
	 * button needs `position: relative`; the artwork is the reference's own
	 * `--xf-snow` gradient, falling back to the same shape as a data URI.
	 */
	let {
		top = -9,
		height = 18,
		left = -3,
		right = -3
	}: { top?: number; height?: number; left?: number; right?: number } = $props();
</script>

{#if xmas.enabled}
	<span
		class="xf-cap"
		aria-hidden="true"
		style="top:{top}px;height:{height}px;left:{left}px;right:{right}px;background-image:var(--xf-snow, url('{SNOW_CAP}'))"
	></span>
{/if}
