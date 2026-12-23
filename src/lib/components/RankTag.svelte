<script lang="ts">
	interface Props {
		level: number;
		size?: 'xs' | 'md' | '';
		still?: boolean;
		seed?: string;
		class?: string;
	}

	let { level = 1, size = '', still = false, seed = '', class: extra = '' }: Props = $props();

	const TIERS = [
		{ id: 'basic', label: 'Basic', min: 1, tilt: 0, color: '#a3e635', dots: [] as string[] },
		{ id: 'bronze', label: 'Bronze', min: 10, tilt: -18, color: '#f97316', dots: ['#f97316'] },
		{
			id: 'silver',
			label: 'Silver',
			min: 20,
			tilt: -18,
			color: '#06b6d4',
			dots: ['#06b6d4', '#a0e3ef']
		},
		{ id: 'gold', label: 'Gold', min: 30, tilt: -20, color: '#eab308', dots: [] as string[] },
		{ id: 'platinum', label: 'Platinum', min: 40, tilt: 22, color: '#14b8a6', dots: ['#ffffff'] },
		{
			id: 'emerald',
			label: 'Emerald',
			min: 50,
			tilt: 22,
			color: '#10b981',
			dots: ['#ffffff', '#a4e4cf']
		},
		{ id: 'ruby', label: 'Ruby', min: 60, tilt: 0, color: '#ef4444', dots: ['#ffffff'] },
		{
			id: 'diamond',
			label: 'Diamond',
			min: 70,
			tilt: 0,
			color: '#d946ef',
			dots: ['#ffffff', '#f1b9f9']
		},
		{ id: 'radiant', label: 'Radiant', min: 80, tilt: 0, color: '#fbbf24', dots: [] as string[] },
		{ id: 'eternal', label: 'Eternal', min: 100, tilt: 0, color: '#dbeafe', dots: [] as string[] }
	];

	/**
	 * The ring art is the reference's own per-tier SVG: a stroked circle at Basic
	 * (the green dot), then ellipse arcs, gloss and an inner disc from Bronze up.
	 */
	const ART: Record<string, string> = {
		basic:
			'<circle cx="15" cy="12" r="6.6" fill="none" stroke="#a3e635" stroke-opacity=".5" stroke-width="1.2"/>',
		bronze:
			'<defs><linearGradient id="rto-bronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdcaa6"/><stop offset=".42" stop-color="#f97316"/><stop offset="1" stop-color="#7c3a0b"/></linearGradient></defs><ellipse cx="15" cy="12" rx="13.8" ry="4.14" transform="rotate(-18 15 12)" fill="none" stroke="#f97316" stroke-opacity=".3" stroke-width=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-bronze)"/><circle cx="15" cy="12" r="6.1" fill="#3b2010" stroke="#fdcaa6" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/>',
		silver:
			'<defs><linearGradient id="rto-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a0e3ef"/><stop offset=".42" stop-color="#06b6d4"/><stop offset="1" stop-color="#035b6a"/></linearGradient></defs><ellipse cx="15" cy="12" rx="13.8" ry="4.14" transform="rotate(-18 15 12)" fill="none" stroke="#06b6d4" stroke-opacity=".3" stroke-width=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-silver)"/><circle cx="15" cy="12" r="6.1" fill="#0a2d36" stroke="#a0e3ef" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/>',
		gold: '<defs><linearGradient id="rto-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e2a1"/><stop offset=".42" stop-color="#eab308"/><stop offset="1" stop-color="#755a04"/></linearGradient></defs><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f7e2a1" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-gold)"/><circle cx="15" cy="12" r="6.1" fill="#382d0e" stroke="#f7e2a1" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f7e2a1" stroke-width="1.1"/>',
		platinum:
			'<defs><linearGradient id="rto-platinum" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a6e4dd"/><stop offset=".42" stop-color="#14b8a6"/><stop offset="1" stop-color="#0a5c53"/></linearGradient></defs><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#a6e4dd" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-platinum)"/><circle cx="15" cy="12" r="6.1" fill="#0d2e2d" stroke="#a6e4dd" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#a6e4dd" stroke-width="1.1"/>',
		emerald:
			'<defs><linearGradient id="rto-emerald" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a4e4cf"/><stop offset=".42" stop-color="#10b981"/><stop offset="1" stop-color="#085c40"/></linearGradient></defs><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#a4e4cf" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-emerald)"/><circle cx="15" cy="12" r="6.1" fill="#0c2e26" stroke="#a4e4cf" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-20 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#a4e4cf" stroke-width="1.1"/>',
		ruby: '<defs><linearGradient id="rto-ruby" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f9b8b8"/><stop offset=".42" stop-color="#ef4444"/><stop offset="1" stop-color="#782222"/></linearGradient></defs><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1" stroke-opacity=".5"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-ruby)"/><circle cx="15" cy="12" r="6.1" fill="#39161a" stroke="#f9b8b8" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f9b8b8" stroke-width="1.1"/>',
		diamond:
			'<defs><linearGradient id="rto-diamond" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1b9f9"/><stop offset=".42" stop-color="#d946ef"/><stop offset="1" stop-color="#6c2378"/></linearGradient></defs><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1" stroke-opacity=".5"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 1 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1" stroke-opacity=".5"/><circle cx="15" cy="12" r="7.2" fill="url(#rto-diamond)"/><circle cx="15" cy="12" r="6.1" fill="#34173c" stroke="#f1b9f9" stroke-opacity=".4" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".6" stroke-width=".8" fill="none" stroke-linecap="round"/><path transform="rotate(-24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1"/><path transform="rotate(24 15 12)" d="M1.6 12a13.4 3.7 0 0 0 26.8 0" fill="none" stroke="#f1b9f9" stroke-width="1.1"/>',
		radiant:
			'<defs><radialGradient id="rto-ggl" cx=".5" cy=".5" r=".5"><stop offset=".6" stop-color="#fbbf24" stop-opacity=".6"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient><linearGradient id="rto-radiant" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".45" stop-color="#f472b6"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><circle cx="15" cy="12" r="9.6" fill="url(#rto-ggl)"/><circle cx="15" cy="12" r="7.4" fill="url(#rto-radiant)"/><circle cx="15" cy="12" r="6.1" fill="#15101c" stroke="#fff" stroke-opacity=".5" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".75" stroke-width=".8" fill="none" stroke-linecap="round"/>',
		eternal:
			'<defs><linearGradient id="rto-eternal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5f9ff"/><stop offset=".42" stop-color="#93c5fd"/><stop offset="1" stop-color="#4338ca"/></linearGradient></defs><circle cx="15" cy="12" r="7.2" fill="url(#rto-eternal)"/><circle cx="15" cy="12" r="6.1" fill="#0b1224" stroke="#dbeafe" stroke-opacity=".45" stroke-width=".5"/><path d="M9.6 8.6A6.6 6.6 0 0 1 14 5.5" stroke="#fff" stroke-opacity=".7" stroke-width=".8" fill="none" stroke-linecap="round"/>'
	};

	const rank = $derived([...TIERS].reverse().find((t) => level >= t.min) ?? TIERS[0]);
	const lv = $derived(Math.max(1, Math.floor(Number(level) || 1)));
	/* Stagger the orbit by level and name so two members of one rank never spin in lockstep. */
	const delay = $derived.by(() => {
		let h = lv;
		for (const ch of String(seed ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
		return `-${(h % 120) * 100}ms`;
	});
	const orbit = $derived(
		rank.dots.map((color, i) => ({ color, up: i === 0, phase: `-${i * 6000}ms` }))
	);
	const moving = $derived(!still && (rank.dots.length > 0 || rank.id === 'radiant'));
</script>

<span
	class="rt rt-{rank.id} {size ? `rt-${size}` : ''} {moving ? 'rt-on' : ''} {extra}"
	title={rank.id === 'basic' ? `Level ${lv}` : `${rank.label} rank · Level ${lv}`}
	aria-label={rank.id === 'basic' ? `Level ${lv}` : `${rank.label} rank · Level ${lv}`}
	style={`--rt-c: ${rank.color}; --rt-d: ${delay};`}
>
	<span class="rt-w">
		<svg viewBox="0 0 30 24" aria-hidden="true">{@html ART[rank.id]}</svg>
		<span class="rt-lv">{lv}</span>
		{#each orbit as o, i (o.color + i)}
			<span class="rt-o" aria-hidden="true" style={`--tilt: ${rank.tilt}deg;`}>
				<b
					style={`background: ${o.color}; --x: 0em; --y: ${o.up ? '-0.345em' : '0.345em'}; --ph: ${o.phase};`}
				></b>
			</span>
		{/each}
	</span>
	<span class="rt-n">{rank.label}</span>
</span>
