<script lang="ts">
	import { post } from '$lib/api';
	import { page } from '$app/state';

	const token = $derived((page.data as any).token ?? '');
	let phase = $state<'checking' | 'ok' | 'fail'>('checking');
	let message = $state('');

	$effect(() => {
		const value = token;
		if (!value) {
			phase = 'fail';
			message = 'This link is missing its token. Open the link from your email again.';
			return;
		}
		post('/api/v1/auth/verify', { token: value })
			.then(() => {
				phase = 'ok';
			})
			.catch((err: any) => {
				phase = 'fail';
				message = err?.message ?? 'That confirmation link is not valid.';
			});
	});
</script>

<svelte:head>
	<title>Confirm email — CloudHub</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto max-w-md px-4 pt-24 pb-16 text-center">
	{#if phase === 'checking'}
		<h1 class="text-2xl font-black tracking-tight text-white">Confirming your email…</h1>
		<p class="mt-3 text-sm text-zinc-400">One moment.</p>
	{:else if phase === 'ok'}
		<h1 class="text-2xl font-black tracking-tight text-white">Email confirmed</h1>
		<p class="mt-3 text-sm text-zinc-400">
			Your account is active. You can close this tab and sign in.
		</p>
		<a
			href="/?auth=login"
			class="mt-6 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-black"
			>Sign in</a
		>
	{:else}
		<h1 class="text-2xl font-black tracking-tight text-white">We could not confirm that link</h1>
		<p class="mt-3 text-sm text-zinc-400">{message}</p>
		<a
			href="/?auth=login"
			class="mt-6 inline-block rounded-lg border border-white/10 px-5 py-2.5 text-sm font-semibold text-zinc-200"
			>Back to sign in</a
		>
	{/if}
</div>
