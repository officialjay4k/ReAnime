<script lang="ts">
	import { post } from '$lib/api';
	import { page } from '$app/state';

	const token = $derived((page.data as any).token ?? '');
	let password = $state('');
	let confirm = $state('');
	let busy = $state(false);
	let done = $state(false);
	let message = $state('');

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		message = '';
		if (password.length < 6) {
			message = 'Use at least six characters.';
			return;
		}
		if (password !== confirm) {
			message = 'The two passwords do not match.';
			return;
		}
		busy = true;
		try {
			await post('/api/v1/auth/reset', { token, password });
			done = true;
		} catch (err: any) {
			message = err?.message ?? 'That reset link is not valid.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Choose a new password — ReAnime</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto max-w-md px-4 pt-24 pb-16">
	<h1 class="text-2xl font-black tracking-tight text-white">Choose a new password</h1>

	{#if done}
		<p class="mt-3 text-sm text-zinc-400">Your password is updated. You can sign in now.</p>
		<a
			href="/?auth=login"
			class="mt-6 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-black"
			>Sign in</a
		>
	{:else}
		<form class="mt-6 space-y-3" onsubmit={submit}>
			<label class="block">
				<span class="text-xs font-semibold text-zinc-400">New password</span>
				<input
					type="password"
					bind:value={password}
					autocomplete="new-password"
					required
					class="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-primary"
				/>
			</label>
			<label class="block">
				<span class="text-xs font-semibold text-zinc-400">Repeat password</span>
				<input
					type="password"
					bind:value={confirm}
					autocomplete="new-password"
					required
					class="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-primary"
				/>
			</label>
			{#if message}<p class="text-xs text-red-400">{message}</p>{/if}
			<button
				type="submit"
				disabled={busy}
				class="w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60"
				>{busy ? 'Saving…' : 'Save password'}</button
			>
		</form>
	{/if}
</div>
