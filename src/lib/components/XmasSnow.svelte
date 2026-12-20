<script lang="ts">
	import { xmas } from '$lib/stores/xmas.svelte';

	const state = $derived.by(() => {
		const amount = xmas.amount;
		if (amount <= 0) return null;
		return {
			thin: amount < 40,
			showers: amount < 100,
			deep: amount >= 100,
			peak: (0.45 + (amount / 100) * 0.55).toFixed(2),
			len: `${Math.round(46 - (amount / 100) * 34)}s`
		};
	});
</script>

{#if xmas.enabled && state}
	<div
		class="xs c-1lu0cs7"
		class:xs-thin={state.thin}
		class:xs-showers={state.showers}
		class:xs-on={state.showers}
		class:xs-deep={state.deep}
		style="--xs-peak: {state.peak}; --xs-len: {state.len};"
		aria-hidden="true"
	>
		<div class="xs-tilt xs-tilt-a c-1lu0cs7"><div class="xs-fall xs-far c-1lu0cs7"></div></div>
		<div class="xs-tilt xs-tilt-b c-1lu0cs7"><div class="xs-fall xs-mid c-1lu0cs7"></div></div>
		<div class="xs-tilt xs-tilt-c c-1lu0cs7"><div class="xs-fall xs-near c-1lu0cs7"></div></div>
		<div class="xs-fall xs-flurry c-1lu0cs7"></div>
		<div class="xs-veil c-1lu0cs7"></div>
	</div>
{/if}
