<script lang="ts">
	import { page } from '$app/state';
	import { xmas } from '$lib/stores/xmas.svelte';

	/** The watch page keeps the theme and drops the snow: a flurry over a video is
	 *  the one place the reference does not draw it. */
	const onWatch = $derived(page.url.pathname.startsWith('/watch'));

	const amount = $derived(xmas.amount);
	const peak = $derived((0.0086 * amount).toFixed(3));
	const deep = $derived(amount >= 70);
	/** Full snow is a state, not a shower: it never thins out or stops. */
	const endless = $derived(amount >= 70);
	const thin = $derived(amount <= 20);
	/** 10.5s, the length the reference passes as `--xs-len`: the flurry rises, holds,
	 *  then thins out to nothing, and does not come back until the theme arrives again. */
	const len = 10_500;

	let on = $state(false);
	let run = 0;

	$effect(() => {
		if (!xmas.enabled || onWatch || amount <= 0) {
			on = false;
			return;
		}
		if (endless) {
			// No timer: the overlay stays on until the theme or the route changes.
			xmas.arriving;
			on = true;
			return;
		}
		// `arriving` flips when the theme is switched on, which is the second moment
		// the reference restarts the shower; the first is the page that loads with it.
		xmas.arriving;
		const mine = ++run;
		on = true;
		const timer = window.setTimeout(() => {
			if (mine === run) on = false;
		}, len);
		return () => clearTimeout(timer);
	});
</script>

{#if xmas.enabled && !onWatch && amount > 0}
	<div
		class="xs c-1lu0cs7 xs-showers"
		class:xs-thin={thin}
		class:xs-on={on}
		class:xs-deep={deep}
		class:xs-endless={endless}
		style="--xs-peak: {peak}; --xs-len: {len}ms;"
		aria-hidden="true"
	>
		<div class="xs-veil c-1lu0cs7">
			<div class="xs-tilt xs-tilt-a c-1lu0cs7"><div class="xs-fall xs-far c-1lu0cs7"></div></div>
			<div class="xs-tilt xs-tilt-b c-1lu0cs7">
				<div class="xs-fall xs-mid c-1lu0cs7"></div>
				<div class="xs-fall xs-flurry c-1lu0cs7"></div>
			</div>
			<div class="xs-tilt xs-tilt-c c-1lu0cs7"><div class="xs-fall xs-near c-1lu0cs7"></div></div>
		</div>
	</div>
{/if}

<style>
	/* Full snow holds instead of running the reference's 10.5s shower, and the
	 * two things that made the overlay expensive go with it: the full-screen
	 * mask (a repaint every frame) and the arrival shard layer, which animated a
	 * second tiled background on top of the first three. */
	:global(.xs.xs-endless) {
		-webkit-mask-image: none;
		mask-image: none;
		animation: none !important;
		opacity: 1 !important;
	}
	:global(.xs.xs-endless .xs-veil) {
		animation: none !important;
		opacity: 1 !important;
	}
	:global(.xs.xs-endless .xs-flurry) {
		display: none;
		animation: none;
	}
</style>
