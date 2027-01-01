<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import '$lib/styles/random.css';

	let { data } = $props();

	onMount(() => {
		if (!data.slug) {
			goto('/search', { replaceState: true });
			return;
		}
		const timer = setTimeout(() => goto(`/anime/${data.slug}`, { replaceState: true }), 1400);
		return () => clearTimeout(timer);
	});
</script>

<svelte:head>
	<title>Random | CloudHub</title>
</svelte:head>

<main class="flex min-h-[60vh] flex-col items-center justify-center">
	<div class="rnd-scene" aria-hidden="true">
		<div class="rnd-scene" aria-hidden="true">
			<div class="rnd-hop is-rolling">
				<div class="rnd-die is-rolling">
					<span class="rnd-face" style="transform: translateZ(var(--rnd-half));">
						<i class="rnd-pip" style="grid-column: 2; grid-row: 2;"> </i>
					</span>
					<span class="rnd-face" style="transform: rotateY(180deg) translateZ(var(--rnd-half));">
						<i class="rnd-pip" style="grid-column: 1; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 1; grid-row: 2;"> </i>
						<i class="rnd-pip" style="grid-column: 1; grid-row: 3;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 2;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 3;"> </i>
					</span>
					<span class="rnd-face" style="transform: rotateY(90deg) translateZ(var(--rnd-half));">
						<i class="rnd-pip" style="grid-column: 1; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 3;"> </i>
					</span>
					<span class="rnd-face" style="transform: rotateY(-90deg) translateZ(var(--rnd-half));">
						<i class="rnd-pip" style="grid-column: 1; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 2; grid-row: 2;"> </i>
						<i class="rnd-pip" style="grid-column: 1; grid-row: 3;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 3;"> </i>
					</span>
					<span class="rnd-face" style="transform: rotateX(90deg) translateZ(var(--rnd-half));">
						<i class="rnd-pip" style="grid-column: 1; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 2; grid-row: 2;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 3;"> </i>
					</span>
					<span class="rnd-face" style="transform: rotateX(-90deg) translateZ(var(--rnd-half));">
						<i class="rnd-pip" style="grid-column: 1; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 1;"> </i>
						<i class="rnd-pip" style="grid-column: 1; grid-row: 3;"> </i>
						<i class="rnd-pip" style="grid-column: 3; grid-row: 3;"> </i>
					</span>
				</div>
			</div>
			<span class="rnd-glow is-rolling"> </span>
		</div>
		<span class="rnd-glow is-rolling"></span>
	</div>
	<p class="rnd-caption" role="status">Rolling a pick for you</p>
</main>
