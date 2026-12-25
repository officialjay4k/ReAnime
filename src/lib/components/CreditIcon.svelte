<script lang="ts">
	let { size = 16, class: extra = '' }: { size?: number; class?: string } = $props();
</script>

<img
	src="/cloudhub-credits.png"
	alt=""
	aria-hidden="true"
	width={size}
	height={size}
	class={`credit-icon shrink-0 object-contain ${extra}`}
	style={`width:${size}px;height:${size}px`}
/>

<style>
	:global(html.xmas) .credit-icon,
	:global(html[data-xmas='1']) .credit-icon {
		filter: hue-rotate(155deg) saturate(1.2) brightness(1.15);
	}
</style>
