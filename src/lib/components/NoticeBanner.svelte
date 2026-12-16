<script lang="ts">
	import { browser } from '$app/environment';

	// Dismissal is remembered for the browser, keyed the same way the site keys
	// its other preferences.
	const KEY = 'project_r_notice_dismissed';
	let dismissed = $state(false);
	$effect(() => {
		if (browser) dismissed = localStorage.getItem(KEY) === '1';
	});

	function dismiss() {
		dismissed = true;
		if (browser) localStorage.setItem(KEY, '1');
	}
</script>

{#if !dismissed}
	<div class="notice c-1744olk">
		<span class="notice-hatch c-1744olk" aria-hidden="true"></span>
		<span class="notice-arc c-1744olk" aria-hidden="true"></span>
		<a href="https://reindex.to" target="_blank" rel="noopener noreferrer" class="notice-link c-1744olk">
			<span class="notice-icon c-1744olk">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="h-4 w-4"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"></path></svg>
			</span>
			<span class="notice-eyebrow c-1744olk">
				<span class="notice-eyebrow-text c-1744olk">Domain List update</span>
				<span class="notice-ruler c-1744olk" aria-hidden="true"></span>
			</span>
			<span class="notice-text c-1744olk">Psst!! you know that there are backup domains for reanime? click here to bookmark it in case you lost us :)</span>
		</a>
		<a class="notice-cta c-1744olk" href="https://discord.com/invite/SMNYA4Q6vD" target="_blank" rel="noopener noreferrer">
			<span class="notice-cta-text">Discord</span>
			<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="h-3.5 w-3.5"><path d="m9 18 6-6-6-6"></path></svg>
		</a>
		<button class="notice-dismiss c-1744olk" aria-label="Dismiss announcement" onclick={dismiss}>
			<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="h-3.5 w-3.5"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
		</button>
	</div>
{/if}
