<script lang="ts">
	import { page } from '$app/state';

	const status = $derived(page.status);
	const message = $derived(
		status === 404
			? "We couldn't find the page you're looking for. Try going back home, or search for what you wanted to watch."
			: (page.error?.message ?? 'Something went wrong, please try again later.')
	);
</script>

<svelte:head>
	<title>{status} — Error | Re:ANIME</title>
</svelte:head>

<!-- Upstream answers unknown paths with a bare full-screen panel: no shell, no nav. -->
<div class="fixed inset-0 z-[100] flex items-center justify-center bg-[#050505]">
	<div
		class="flex min-h-[calc(100dvh_/_var(--vz))] w-full flex-col items-center justify-center text-white"
		style="--vz: 1; font-family: system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji'"
	>
		<div class="text-center">
			<div class="flex items-center justify-center">
				<h1
					class="m-0 mr-5 inline-block border-r border-white/30 pr-6 align-top text-2xl leading-[49px] font-medium tracking-tight"
				>
					{status}
				</h1>
				<div class="inline-block h-[49px] text-left align-middle leading-[49px]">
					<h2 class="m-0 text-sm leading-[49px] font-semibold">{message}</h2>
				</div>
			</div>
		</div>
	</div>
</div>
