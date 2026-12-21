<script lang="ts">
import { page } from '$app/state';
import { xmas } from '$lib/stores/xmas.svelte';

/** The watch page keeps the theme and drops the snow: a flurry over a video is
 *  the one place the reference does not draw it. */
const onWatch = $derived(page.url.pathname.startsWith('/watch'));

const amount = $derived(xmas.amount);
const peak = $derived(Math.min(1, 0.55 + 0.0045 * amount).toFixed(3));
const deep = $derived(amount >= 70);
const thin = $derived(amount <= 20);
const showers = $derived(amount < 100);
/** One shower, then a rest: `xs-on` is what makes the layers visible at all. */
const len = 9_000;
const rest = 26_000;

let on = $state(false);

$effect(() => {
if (!xmas.enabled || !showers) {
on = false;
return;
}
let timer = 0;
const cycle = (next: boolean) => {
on = next;
timer = window.setTimeout(() => cycle(!next), next ? len : rest);
};
cycle(true);
return () => clearTimeout(timer);
});
</script>

{#if xmas.enabled && !onWatch && amount > 0}
<div
class="xs c-1lu0cs7"
class:xs-thin={thin}
class:xs-showers={showers}
class:xs-on={on}
class:xs-deep={deep}
style="--xs-peak: {peak}; --xs-len: {len}ms;"
aria-hidden="true"
>
<div class="xs-tilt xs-tilt-a c-1lu0cs7"><div class="xs-fall xs-far c-1lu0cs7"></div></div>
<div class="xs-tilt xs-tilt-b c-1lu0cs7"><div class="xs-fall xs-mid c-1lu0cs7"></div></div>
<div class="xs-tilt xs-tilt-c c-1lu0cs7"><div class="xs-fall xs-near c-1lu0cs7"></div></div>
<div class="xs-fall xs-flurry c-1lu0cs7"></div>
<div class="xs-veil c-1lu0cs7"></div>
</div>
{/if}
