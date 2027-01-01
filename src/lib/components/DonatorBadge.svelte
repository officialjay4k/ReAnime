<script lang="ts">
	let { label = 'Donator' }: { label?: string } = $props();
</script>

<span
	class="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300"
	title="Donator — keeps CloudHub running"
>
	<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true" class="shrink-0">
		<defs>
			<radialGradient id="donator-gold" cx="34%" cy="26%" r="78%">
				<stop offset="0%" stop-color="#fff6d5" />
				<stop offset="42%" stop-color="#fcd34d" />
				<stop offset="78%" stop-color="#e0a11b" />
				<stop offset="100%" stop-color="#8a5a08" />
			</radialGradient>
			<linearGradient id="donator-heart" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0%" stop-color="#6ee7b7" />
				<stop offset="100%" stop-color="#047857" />
			</linearGradient>
			<linearGradient id="donator-shine" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color="#fff" stop-opacity="0.85" />
				<stop offset="55%" stop-color="#fff" stop-opacity="0" />
			</linearGradient>
		</defs>
		<circle cx="12" cy="12" r="11" fill="#0b3b2e" />
		<circle cx="12" cy="12" r="10" fill="url(#donator-gold)" />
		<circle
			cx="12"
			cy="12"
			r="10"
			fill="none"
			stroke="#065f46"
			stroke-width="1.1"
			stroke-opacity="0.9"
		/>
		<circle
			cx="12"
			cy="12"
			r="7.9"
			fill="none"
			stroke="#fff3c4"
			stroke-width="0.8"
			stroke-opacity="0.45"
		/>
		<path
			d="M12 17.6 6.4 12a3.55 3.55 0 0 1 5-5l.6.6.6-.6a3.55 3.55 0 0 1 5 5Z"
			fill="url(#donator-heart)"
			stroke="#022c22"
			stroke-width="0.9"
			stroke-linejoin="round"
			transform="translate(12 12) scale(0.6) translate(-12 -12)"
		/>
		<path d="M12 2a10 10 0 0 0-7.7 3.6L12 12Z" fill="url(#donator-shine)" opacity="0.55" />
	</svg>
	{label}
</span>
