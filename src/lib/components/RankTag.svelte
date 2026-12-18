<script lang="ts">
	interface Props {
		level: number;
		size?: 'xs' | 'md' | '';
		class?: string;
	}

	let { level = 1, size = '', class: extra = '' }: Props = $props();

	const TIERS = [
		{ tier: 'basic', name: 'Basic', min: 1, color: '#a3e635', particles: 0 },
		{ tier: 'bronze', name: 'Bronze', min: 10, color: '#f97316', particles: 0 },
		{ tier: 'silver', name: 'Silver', min: 20, color: '#06b6d4', particles: 2 },
		{ tier: 'gold', name: 'Gold', min: 30, color: '#eab308', particles: 2 },
		{ tier: 'platinum', name: 'Platinum', min: 40, color: '#14b8a6', particles: 3 },
		{ tier: 'emerald', name: 'Emerald', min: 50, color: '#10b981', particles: 3 },
		{ tier: 'ruby', name: 'Ruby', min: 60, color: '#ef4444', particles: 3 },
		{ tier: 'diamond', name: 'Diamond', min: 70, color: '#d946ef', particles: 4 },
		{ tier: 'radiant', name: 'Radiant', min: 80, color: '#fbbf24', particles: 4 },
		{ tier: 'eternal', name: 'Eternal', min: 100, color: '#dbeafe', particles: 4 }
	];

	const rank = $derived([...TIERS].reverse().find((t) => level >= t.min) ?? TIERS[0]);
	const orbit = $derived(
		Array.from({ length: rank.particles }, (_, i) => ({
			tilt: `${-18 + i * 36}deg`,
			color: i % 2 === 0 ? rank.color : `color-mix(in oklab, ${rank.color} 55%, white)`,
			x: `${(i % 2 === 0 ? -1 : 1) * 0.04 * i}em`,
			y: `${(i % 2 === 0 ? -1 : 1) * 0.345}em`,
			phase: `${-i * 3000}ms`
		}))
	);
</script>

<span
	class="rt rt-{rank.tier} {size ? `rt-${size}` : ''} {extra}"
	title="{rank.name} rank · Level {level}"
	aria-label="{rank.name} rank · Level {level}"
	style={`--rt-c: ${rank.color}; --rt-d: -${level * 100}ms;`}
>
	<span class="rt-w">
		<span class="rt-ring" aria-hidden="true"></span>
		<span class="rt-lv">{level}</span>
		{#each orbit as o}
			<span class="rt-o" aria-hidden="true" style={`--tilt: ${o.tilt};`}>
				<b style={`background: ${o.color}; --x: ${o.x}; --y: ${o.y}; --ph: ${o.phase};`}></b>
			</span>
		{/each}
	</span>
	<span class="rt-n">{rank.name}</span>
</span>

<style>
	.rt-ring {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 1.6em;
		height: 1.6em;
		transform: translate(-50%, -50%);
		border-radius: 9999px;
		background: radial-gradient(
			circle at 32% 26%,
			color-mix(in oklab, var(--rt-c) 48%, #0b0f14),
			color-mix(in oklab, var(--rt-c) 14%, #05070a) 72%
		);
		box-shadow:
			inset 0 0 0 0.1em color-mix(in oklab, var(--rt-c) 70%, #000),
			0 0 0.45em color-mix(in oklab, var(--rt-c) 45%, transparent);
	}

	.rt-lv {
		z-index: 1;
	}
</style>
