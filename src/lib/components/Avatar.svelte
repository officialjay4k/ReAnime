<script lang="ts">
	import { DEFAULT_AVATAR } from '$lib/avatar';

	let {
		src = '',
		name = '',
		size = 40,
		class: klass = '',
		alt = '',
		fallback = DEFAULT_AVATAR
	}: {
		src?: string;
		name?: string;
		size?: number;
		class?: string;
		alt?: string;
		fallback?: string;
	} = $props();

	const initial = $derived((name || '?').trim().charAt(0).toUpperCase() || '?');
	const px = $derived(`${size * 0.42}px`);
	// A member without a picture still needs a face: the mascot stands in, and the
	// initial only appears if that image itself fails.
	const resolved = $derived(src?.trim() ? src : fallback);
	let failed = $state(false);
</script>

{#if resolved && !failed}
	<img
		src={resolved}
		{alt}
		class="size-full object-cover {klass}"
		loading="lazy"
		onerror={() => (failed = true)}
	/>
{:else}
	<span
		class="grid size-full place-items-center bg-gradient-to-br from-primary/25 to-primary/5 font-black uppercase text-primary {klass}"
		style="font-size:{px}"
		aria-hidden="true">{initial}</span
	>
{/if}
