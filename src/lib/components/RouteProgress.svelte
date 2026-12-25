<script lang="ts">
	import { navigating } from '$app/state';

	let visible = $state(false);
	let hideTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		const active = Boolean(navigating.to);
		if (active) {
			clearTimeout(hideTimer);
			visible = true;
		} else if (visible) {
			hideTimer = setTimeout(() => (visible = false), 180);
		}
		return () => clearTimeout(hideTimer);
	});
</script>

{#if visible}
	<div class="fixed top-0 right-0 left-0 z-[70] h-1 bg-gray-200/10" aria-hidden="true">
		<div
			class="loading-progress h-full bg-gradient-to-r from-primary to-primary/80 shadow-lg shadow-primary/30"
		></div>
	</div>
	<span
		class="fixed top-2 right-3 z-[71] rounded bg-black/75 px-2 py-1 text-[10px] font-semibold text-white shadow-lg"
		role="status">Loading…</span
	>
{/if}

<style>
	.loading-progress {
		width: 100%;
		transform: scaleX(0);
		transform-origin: left;
		animation: lp 2s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
		position: relative;
		overflow: hidden;
	}
	.loading-progress:after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			90deg,
			transparent 0%,
			rgba(255, 255, 255, 0.3) 50%,
			transparent 100%
		);
		transform: translate(-100%);
		animation: lps 1.5s ease-in-out infinite;
	}
	@keyframes lp {
		0% {
			transform: scaleX(0);
		}
		50% {
			transform: scaleX(0.7);
		}
		to {
			transform: scaleX(1);
		}
	}
	@keyframes lps {
		0% {
			transform: translate(-100%);
		}
		to {
			transform: translate(100%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.loading-progress {
			animation-duration: 0.6s;
		}
		.loading-progress:after {
			animation: none;
		}
	}
</style>
