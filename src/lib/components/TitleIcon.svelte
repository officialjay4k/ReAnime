<script lang="ts">
	let { id }: { id: string } = $props();
</script>

{#if id === 'title_godslayer'}
	<svg
		class="title-tag-icon"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		><path d="m14.5 3.5 6 6L10 20H4v-6L14.5 3.5Z" /><path d="m12 6 6 6" /><path
			d="M4 20l3-3"
		/></svg
	>
{:else if id === 'title_one_above_all'}
	<svg class="title-tag-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
		><path d="M3 7l4 3 5-6 5 6 4-3-2 11H5L3 7z" /><path d="M5 19h14v2H5z" /></svg
	>
{:else}
	<svg
		class="title-tag-icon"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		><path d="M20.2 3.8a5.2 5.2 0 0 0-7.4 0L5 11.6V19h7.4l7.8-7.8a5.2 5.2 0 0 0 0-7.4Z" /><path
			d="M16 8 2 22"
		/></svg
	>
{/if}
