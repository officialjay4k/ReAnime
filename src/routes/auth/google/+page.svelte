<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { session } from '$lib/stores/session.svelte';
	let error = $state('');
	onMount(async () => {
		const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
		const access = hash.get('access_token');
		const failed = hash.get('error_description') || hash.get('error');
		if (failed) error = failed.replace(/\+/g, ' ');
		else if (!access) error = 'Google did not return a session. Try again.';
		else {
			const res = await fetch('/api/v1/auth/google', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ access_token: access })
			}).catch(() => null);
			const body = res && res.ok ? await res.json().catch(() => null) : null;
			if (body?.success) {
				await session.refresh();
				await goto('/home', { replaceState: true });
			} else error = body?.message ?? 'Google sign-in failed.';
		}
		history.replaceState(null, '', '/auth/google');
	});
</script>

<svelte:head><title>Signing in | CloudHub</title></svelte:head>
<div class="grid min-h-[60vh] place-items-center px-6 text-center text-white">
	<div class="max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8">
		{#if error}<p class="text-sm text-red-300">{error}</p>
			<a
				href="/"
				class="mt-5 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-bold text-black"
				>Back</a
			>{:else}<div
				class="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-primary"
			></div>
			<p class="text-sm text-zinc-400">Signing you in with Google…</p>{/if}
	</div>
</div>
