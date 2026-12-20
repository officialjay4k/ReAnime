<script lang="ts">
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	let subject = $state('');
	let category = $state('bug');
	let body = $state('');
	let sending = $state(false);

	async function submit() {
		if (!body.trim()) return;
		sending = true;
		try {
			await post('/api/v1/support/tickets', {
				subject: subject || 'Support request',
				category,
				body,
				email: session.user?.email
			});
			subject = '';
			body = '';
			toasts.push('Support', 'Ticket created. We reply in-app.', 'success');
		} catch {
			toasts.push('Support', 'Could not create the ticket.', 'error');
		} finally {
			sending = false;
		}
	}
</script>

<svelte:head>
	<title>Support | Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-2xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">Support</h1>
	<p class="mt-1 text-sm text-zinc-500">Something broken? Tell us and we will fix it.</p>

	<div class="mt-6 space-y-3 rounded-xl border border-white/5 bg-white/[0.02] p-4">
		<label class="block">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-400">Subject</span>
			<input
				bind:value={subject}
				class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
			/>
		</label>
		<label class="block">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-400">Category</span>
			<select
				bind:value={category}
				class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
			>
				<option value="bug">Bug report</option>
				<option value="playback">Playback problem</option>
				<option value="account">Account</option>
				<option value="request">Anime request</option>
				<option value="other">Other</option>
			</select>
		</label>
		<label class="block">
			<span class="mb-1.5 block text-xs font-semibold text-zinc-400">Details</span>
			<textarea
				bind:value={body}
				rows="5"
				class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
			></textarea>
		</label>
		<button
			class="w-full rounded-lg bg-primary py-2 text-sm font-bold text-black disabled:opacity-50"
			disabled={sending || !body.trim()}
			onclick={submit}
		>
			{sending ? 'Sending…' : 'Send ticket'}
		</button>
	</div>

	<div class="mt-6 rounded-xl border border-white/5 p-4 text-xs leading-relaxed text-zinc-500">
		<p class="mb-2 font-bold text-zinc-300">Before you write</p>
		<ul class="list-disc space-y-1 pl-4">
			<li>If a stream stalls, try another server under the player first.</li>
			<li>Hard-refresh (Ctrl/Cmd + Shift + R) after a deploy.</li>
			<li>For a dead episode, include the anime, episode and server.</li>
		</ul>
	</div>
</div>
