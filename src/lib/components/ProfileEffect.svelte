<script lang="ts">
	import { onMount } from 'svelte';
	import { loadPfx, type PfxModule } from '$lib/pfx';

	type Layer = 'banner' | 'behind' | 'front';
	let { id, layer, paused = false }: { id: string; layer: Layer; paused?: boolean } = $props();
	const fxId = $derived(
		id
			.replace(/^fx_/, '')
			.replace('sakura_storm', 'sakura')
			.replace('crimson_slash', 'crimson')
			.replace('frostbite', 'frost')
			.replace('limit_break', 'limit')
	);
	let mod = $state<PfxModule | null>(null);

	onMount(() => {
		let alive = true;
		loadPfx(fxId).then((m) => {
			if (alive) mod = m;
		});
		return () => {
			alive = false;
		};
	});

	const html = $derived(
		!mod ? '' : layer === 'banner' ? mod.b : layer === 'behind' ? mod.ab : mod.af
	);
</script>

{#if html}
	<div class="pfx-box">
		<div class={`pfx-${fxId}`}>
			<div
				class={`pfx ${layer === 'banner' ? 'pfx-b' : 'pfx-a'} ${paused ? 'pfx-paused' : ''}`}
				style={`--t0:${mod?.t0 ?? 0}ms;--te:600ms`}
				aria-hidden="true"
			>
				{@html html}
			</div>
		</div>
	</div>
{/if}

<style>
	:global(.pfx-paused *) {
		animation-play-state: paused !important;
	}
</style>
