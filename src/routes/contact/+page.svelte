<script lang="ts">
	import { post } from '$lib/api';
	import { toasts } from '$lib/stores/app.svelte';

	let name = $state('');
	let email = $state('');
	let body = $state('');
	let sending = $state(false);

	async function send() {
		if (!body.trim() || !email.trim()) return;
		sending = true;
		try {
			await post('/api/v1/support/tickets', {
				subject: `Contact from ${name || email}`,
				category: 'other',
				body,
				email
			});
			body = '';
			toasts.push('Contact', 'Message sent.', 'success');
		} catch {
			toasts.push('Contact', 'Could not send that message.', 'error');
		} finally {
			sending = false;
		}
	}
</script>

<svelte:head>
	<title>Contact — ReAnime</title>
</svelte:head>

<div class="mx-auto max-w-xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">Contact</h1>
	<p class="mt-1 text-sm text-zinc-500">Business, takedown or press — pick a channel below.</p>

	<div class="mt-6 grid gap-2 sm:grid-cols-3">
		{#each [['Business', 'partners@ch.4kun.top'], ['Legal', 'legal@ch.4kun.top'], ['Press', 'press@ch.4kun.top']] as [label, mail]}
			<a
				href="mailto:{mail}"
				class="rounded-lg border border-white/5 bg-white/[0.02] p-3 transition-colors hover:border-white/15"
			>
				<p class="text-xs font-bold text-white">{label}</p>
				<p class="mt-0.5 truncate text-[11px] text-zinc-500">{mail}</p>
			</a>
		{/each}
	</div>

	<div class="mt-6 space-y-3 rounded-xl border border-white/5 bg-white/[0.02] p-4">
		<div class="grid gap-3 sm:grid-cols-2">
			<input
				bind:value={name}
				placeholder="Your name"
				class="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
			/>
			<input
				bind:value={email}
				type="email"
				placeholder="you@example.com"
				class="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
			/>
		</div>
		<textarea
			bind:value={body}
			rows="5"
			placeholder="Message"
			class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
		></textarea>
		<button
			class="w-full rounded-lg bg-primary py-2 text-sm font-bold text-black disabled:opacity-50"
			disabled={sending || !body.trim() || !email.trim()}
			onclick={send}
		>
			{sending ? 'Sending…' : 'Send message'}
		</button>
	</div>
</div>
