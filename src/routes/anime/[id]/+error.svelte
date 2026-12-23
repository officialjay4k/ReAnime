<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>404 — CloudHub</title>
</svelte:head>

<div class="-mt-16 flex min-h-screen items-center justify-center">
	<div class="text-center">
		<h1 class="mb-4 text-4xl font-bold text-white">404</h1>
		<p class="mb-6 text-gray-400">{page.error?.message ?? 'Anime not found'}</p>
		<a href="/" class="rounded-md px-4 py-2" style="background: var(--primary); color: black;"
			>Go Home</a
		>
	</div>
</div>
