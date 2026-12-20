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

<span
	class="rn {cls} {extra}"
	data-name={name}
	style={`--rn-color: ${color}; --rn-delay: ${delay}`}
>
	<span class="rn-c">
		<span class="rn-w rn-w1" data-name={name}></span>
		<span class="rn-w rn-w2" data-name={name}></span>
		<span class="rn-w rn-w3" data-name={name}></span>
	</span>
	<span class="rn-t">{name}</span>
	<span class="rn-fx"><i></i><i></i><i></i></span>
</span>
