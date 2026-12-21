<script lang="ts">
	interface Props {
		sub?: boolean;
		dub?: boolean;
		filler?: boolean;
		recap?: boolean;
	}

	const { sub = false, dub = false, filler = false, recap = false }: Props = $props();
</script>

{#if sub || dub || filler || recap}
	<div class="ep-tags">
		{#if sub}
			<span class="ep-tag sub" title="Subbed">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="h-2.5 w-2.5"
					><rect width="18" height="14" x="3" y="5" rx="2" ry="2" /><path
						d="M7 15h4M15 15h2M7 11h2M13 11h4"
					/></svg
				> Sub
			</span>
		{/if}
		{#if dub}
			<span class="ep-tag dub" title="Dubbed">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="h-2.5 w-2.5"
					><path d="M12 19v3" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><rect
						x="9"
						y="2"
						width="6"
						height="13"
						rx="3"
					/></svg
				> Dub
			</span>
		{/if}
		{#if filler}
			<span class="ep-tag filler" title="Filler">Filler</span>
		{/if}
		{#if recap}
			<span class="ep-tag filler" title="Recap">Recap</span>
		{/if}
	</div>
{/if}
