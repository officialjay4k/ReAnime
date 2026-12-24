<script lang="ts">
	import { onMount } from 'svelte';
	import { loadPfx, type PfxModule } from '$lib/pfx';

	type Layer = 'banner' | 'behind' | 'front';
	let { id, layer }: { id: string; layer: Layer } = $props();
	let mod = $state<PfxModule | null>(null);

	onMount(() => {
		let alive = true;
		loadPfx(id).then((m) => {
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
		<div class={`pfx-${id}`}>
			<div
				class={`pfx ${layer === 'banner' ? 'pfx-b' : 'pfx-a'}`}
				style={`--t0:${mod?.t0 ?? 0}ms;--te:600ms`}
				aria-hidden="true"
			>
				{@html html}
			</div>
		</div>
	</div>
{/if}
