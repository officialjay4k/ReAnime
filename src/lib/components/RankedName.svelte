<script lang="ts">
	interface Props {
		name: string;
		color?: string;
		cls?: string;
		delay?: string;
		class?: string;
	}

	let { name, color = '#e5e7eb', cls = '', delay = '0s', class: extra = '' }: Props = $props();
</script>

<!-- Markup mirrors the reference: rn-th marks a themed plate, rn-bg carries the
	 plate's glow and rn-f its gloss, so the vendored plate CSS applies as written. -->
<span
	class="rn rn-th {cls} rn-on {extra}"
	data-name={name}
	style={`--rn-color: ${color}; --rn-delay: ${delay}`}
>
	<span class="rn-bg" aria-hidden="true"></span>
	<span class="rn-t"><span class="rn-f" aria-hidden="true"></span>{name}</span>
	<span class="rn-c" aria-hidden="true"><span class="rn-w rn-w1" data-name={name}></span></span>
	<span class="rn-fx" aria-hidden="true"><i></i><i></i><i></i></span>
</span>
