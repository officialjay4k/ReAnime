<script lang="ts">
import { xmas } from '$lib/stores/xmas.svelte';

let { origin }: { origin?: { x: number; y: number } } = $props();

let size = $state({ w: 1440, h: 900 });
$effect(() => {
const on = () => (size = { w: innerWidth, h: innerHeight });
on();
addEventListener('resize', on);
return () => removeEventListener('resize', on);
});

const ox = $derived(origin?.x ?? size.w - 80);
const oy = $derived(origin?.y ?? 60);
const letters = 'MERRY CHRISTMAS'.split('');
</script>

{#if xmas.arriving}
<aside
aria-hidden="true"
class="xo c-7l82dr xo-run xo-clip-on"
style="--xo-hold: 550ms; --xo-late: 530ms; --xo-slow: 1500ms; --xo-w: {size.w}px; --xo-h: {size
.h}px; --xo-cx: {size.w / 2}px; --xo-cy: {size.h * 0.47}px; --xo-ox: {ox}px; --xo-oy: {oy}px; --xo-frost: url('/xmas/frost-card.webp');"
>
<div class="xo-wash c-7l82dr"></div>
<i class="xo-ring c-7l82dr"></i>
<i class="xo-ring xo-ring-b c-7l82dr"></i>
<div class="xo-creep c-7l82dr"><i class="xo-band c-7l82dr"></i></div>
<div class="xo-cover c-7l82dr"></div>
<div class="xo-mark c-7l82dr">
<div class="xo-mark-in c-7l82dr">
<svg
class="xo-crystal c-7l82dr"
width="150"
height="150"
viewBox="0 0 100 100"
fill="none"
stroke="#ffffff"
stroke-width="2.6"
stroke-linecap="round"
>
<path d="M50 8v84" />
<path d="M50 24 36 34M50 24l14 10M50 76 36 66M50 76l14-10" />
<path d="M14 30 86 70" />
<path d="M86 30 14 70" />
<path d="M50 34 42 42M50 34l8 8M50 66 42 58M50 66l8-8" />
</svg>
<p class="xo-caption c-7l82dr">
{#each letters as ch, i}
<span class="c-7l82dr" style="--i: {i};">{ch === ' ' ? '\u00a0' : ch}</span>
{/each}
</p>
</div>
</div>
<i class="xo-flash c-7l82dr"></i>
</aside>
{/if}
