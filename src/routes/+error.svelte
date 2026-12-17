<script lang="ts">
	import { page } from '$app/state';

	const status = $derived(page.status);
	const message = $derived(page.error?.message ?? 'Something went wrong');
</script>

<svelte:head>
	<title>{status} — CloudHub</title>
</svelte:head>

<div class="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center text-white">
	<h1 class="text-5xl font-black tracking-tight">{status}</h1>
	<p class="mt-4 text-base text-zinc-400">{message}</p>
	<a href="/home" class="mt-6 rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-black transition hover:brightness-110">Go Home</a>
</div>
