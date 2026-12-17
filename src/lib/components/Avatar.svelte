<script lang="ts">
	let {
		src = '',
		name = '',
		size = 40,
		class: klass = '',
		alt = ''
	}: { src?: string; name?: string; size?: number; class?: string; alt?: string } = $props();

	const initial = $derived((name || '?').trim().charAt(0).toUpperCase() || '?');
	const px = $derived(`${size * 0.42}px`);
</script>

{#if src}
	<img {src} {alt} class="size-full object-cover {klass}" loading="lazy" />
{:else}
	<span
		class="grid size-full place-items-center bg-gradient-to-br from-primary/25 to-primary/5 font-black uppercase text-primary {klass}"
		style="font-size:{px}"
		aria-hidden="true">{initial}</span
	>
{/if}
