<script lang="ts">
import { navigating } from '$app/state';

let width = $state(0);
let show = $state(false);
let timer: ReturnType<typeof setInterval> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

$effect(() => {
const active = Boolean(navigating.to);
clearInterval(timer);
if (active) {
clearTimeout(hideTimer);
show = true;
width = Math.max(width, 10);
timer = setInterval(() => {
if (width < 90) width += Math.max(0.8, (90 - width) * 0.12);
}, 110);
} else if (show) {
width = 100;
hideTimer = setTimeout(() => {
show = false;
width = 0;
}, 260);
}
return () => clearInterval(timer);
});
</script>

{#if show}
<div class="route-progress" role="presentation" aria-hidden="true">
<span style="width: {width}%"></span>
</div>
{/if}

<style>
.route-progress {
position: fixed;
inset: 0 0 auto 0;
height: 2px;
z-index: 100;
pointer-events: none;
}
.route-progress span {
display: block;
height: 100%;
background: var(--primary);
box-shadow: 0 0 8px color-mix(in oklch, var(--primary) 70%, transparent);
transition: width 140ms ease-out;
}
@media (prefers-reduced-motion: reduce) {
.route-progress span {
transition: none;
}
}
</style>
