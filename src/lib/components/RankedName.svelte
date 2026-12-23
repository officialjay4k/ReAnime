<script lang="ts">
	import '$lib/vendor/ranked-name.css';
	import { bandFor, nameplate, platePhase, waveCount } from '$lib/nameplates';
	import { observeVisibility, quantizeStartTimes } from '$lib/motion';
	import { tierForLevel } from '$lib/tier';

	interface Props {
		name: string;
		level?: number;
		plate?: string;
		/** Overrides the tier palette when the API already carries one. */
		color?: string;
		/** Overrides the phase delay when the API already hashed the name. */
		delay?: string;
		/** Legacy: an API-supplied `rn-th-<plate>` class string. */
		cls?: string;
		class?: string;
	}

	let {
		name,
		level = 1,
		plate = '',
		color,
		delay,
		cls = '',
		class: extra = ''
	}: Props = $props();

	const tier = $derived(tierForLevel(level));
	const plateDef = $derived(nameplate(plate || /rn-th-([a-z]+)/.exec(cls)?.[1] || ''));
	const eternal = $derived(!plateDef && tier.id === 'eternal');
	const band = $derived(bandFor(tier.id, plateDef?.id));
	const waves = $derived(waveCount(band, eternal));

	/** Name-derived phase, so names never shine in lockstep and a re-render keeps its phase. */
	const phase = $derived(delay ?? platePhase(name, eternal));
	const palette = $derived(color || plateDef?.color || tier.colorHex);

	let on = $state(false);

	const observe = (node: Element) => observeVisibility(node, (visible) => (on = visible));

	$effect(() => {
		if (on && (waves || eternal)) quantizeStartTimes(document.body, 25, eternal);
	});
</script>

<!-- The reference's structure, kept whole: the plate glow and gloss only exist
     when a plate is worn, the shine waves only pass over an un-plated name, and
     the eternal plate swaps waves for the eclipse layers. -->
<span
	class="rn {plateDef ? `rn-th rn-th-${plateDef.id}` : `rn-${tier.id}`} {plateDef &&
	band === 'molten'
		? 'rn-molten'
		: ''} {plateDef && band === 'drift' ? 'rn-drift' : ''} {on ? 'rn-on' : ''} {extra}"
	data-name={name}
	style={`--rn-color: ${palette}; --rn-delay: ${phase}`}
	use:observe
>
	{#if plateDef}
		<span class="rn-bg" data-name={name} aria-hidden="true"></span>
	{/if}
	{#if eternal}
		<span class="rn-e" aria-hidden="true">
			<span class="rn-ec rn-ec1" data-name={name}></span>
			<span class="rn-ec rn-ec2" data-name={name}></span>
			<span class="rn-ec rn-ec3" data-name={name}></span>
			<span class="rn-ef" data-name={name}></span>
			<span class="rn-er" data-name={name}></span>
			{#if on}<span class="rn-eg"><span class="rn-w rn-wg" data-name={name}></span></span>{/if}
		</span>
	{/if}
	{#if plateDef}
		<span class="rn-f" data-name={name} aria-hidden="true"></span>
	{/if}
	<span class="rn-t" data-name={name}>{name}</span>
	{#if on}
		{#if eternal}
			<span class="rn-fx rn-ob" aria-hidden="true"
				><span class="rn-ox"><span class="rn-oy"><b></b></span></span></span
			>
			<span class="rn-fx rn-of" aria-hidden="true"
				><span class="rn-ox"><span class="rn-oy"><b></b></span></span></span
			>
		{:else}
			<span class="rn-c" aria-hidden="true" data-name={name}>
				<span class="rn-w rn-w1" data-name={name}></span>
				{#if waves > 1}<span class="rn-w rn-w2" data-name={name}></span>{/if}
				{#if waves > 2}<span class="rn-w rn-w3" data-name={name}></span>{/if}
			</span>
		{/if}
		{#if plateDef?.fx}
			<span class="rn-fx" aria-hidden="true"><i></i><i></i><i></i></span>
		{/if}
	{/if}
</span>
