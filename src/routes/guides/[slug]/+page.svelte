<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as { slug: string; html: string });
</script>

<svelte:head>
	<title
		>{data.slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} - CloudHub Guides</title
	>
</svelte:head>

<div class="guide-html">{@html data.html}</div>
