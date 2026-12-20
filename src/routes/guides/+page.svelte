<script lang="ts">
	import { onMount } from 'svelte';
	import indexHtml from '$lib/data/guides/index.html?raw';

	onMount(() => {
		const input = document.querySelector<HTMLInputElement>('.guide-search');
		if (!input) return;
		const filter = () => {
			const term = input.value.trim().toLowerCase();
			for (const row of document.querySelectorAll<HTMLAnchorElement>('.guide-row')) {
				row.style.display = !term || row.textContent!.toLowerCase().includes(term) ? '' : 'none';
			}
		};
		input.addEventListener('input', filter);
		return () => input.removeEventListener('input', filter);
	});
</script>

<svelte:head>
	<title>Guides - Re:ANIME</title>
	<meta
		name="description"
		content="How the site works and how to get the most out of it. Search below or just browse."
	/>
</svelte:head>

<div class="guide-html">{@html indexHtml}</div>
