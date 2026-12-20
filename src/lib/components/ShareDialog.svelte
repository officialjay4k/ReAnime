<script lang="ts">
	import { toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';

	interface Props {
		open: boolean;
		title: string;
		url: string;
		onclose: () => void;
		/** Invite mode: members get their trackable code instead of a plain link. */
		invite?: boolean;
	}

	let { open, title, url, onclose, invite = false }: Props = $props();

	let inviteCode = $state<string | null>(null);
	let inviteUses = $state(0);

	$effect(() => {
		if (!open || !invite || !session.user) return;
		let live = true;
		fetch('/api/v1/invites')
			.then((r) => (r.ok ? r.json() : null))
			.then((d) => {
				if (!live || !d?.code) return;
				inviteCode = d.code;
				inviteUses = d.uses ?? 0;
			})
			.catch(() => null);
		return () => {
			live = false;
		};
	});

	const shareUrl = $derived(inviteCode ? `https://ch.4kun.top/?invite=${inviteCode}` : url);

	async function copyInvite() {
		if (!inviteCode) return;
		try {
			await navigator.clipboard.writeText(
				`Join me on Re:ANIME: https://ch.4kun.top/?invite=${inviteCode}`
			);
			toasts.push('Invite', 'Invite link copied.', 'success');
		} catch {
			toasts.push('Invite', inviteCode, 'default');
		}
	}

	const targets = [
		{
			label: 'X',
			href: () => `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}`
		},
		{
			label: 'Facebook',
			href: () => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
		},
		{
			label: 'WhatsApp',
			href: () => `https://wa.me/?text=${encodeURIComponent(`${title} ${shareUrl}`)}`
		},
		{ label: 'Telegram', href: () => `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}` }
	];

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(shareUrl);
			toasts.push('Share', 'Link copied to clipboard.', 'success');
			onclose();
		} catch {
			toasts.push('Share', url, 'default');
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') onclose();
	}
</script>

<svelte:window onkeydown={open ? onkeydown : undefined} />

{#if open}
	<div
		class="fixed inset-0 z-[10001] bg-black/95 animate-in fade-in-0 duration-200"
		role="presentation"
		onclick={onclose}
	></div>
	<div
		role="dialog"
		aria-modal="true"
		aria-labelledby="share-title"
		class="fixed top-[50%] left-[50%] z-[10002] grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0a0a0a] p-0 text-white shadow-2xl shadow-black/60 duration-200 animate-in fade-in-0 zoom-in-95 sm:max-w-[420px]"
	>
		<div class="h-1 w-full bg-gradient-to-r from-primary/60 via-primary to-primary/60"></div>
		<div class="relative overflow-hidden px-7 pt-7 pb-5">
			<div
				class="pointer-events-none absolute -top-10 left-1/2 h-32 w-64 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
			></div>
			<div class="relative">
				<div id="share-title" class="text-2xl font-black tracking-tight text-white">
					Share Anime
				</div>
				<p class="mt-1 line-clamp-1 text-sm text-gray-500">Share "{title}" with your friends.</p>
			</div>
		</div>
		<div class="px-7 pb-7">
			<div class="mb-6 grid grid-cols-4 gap-3">
				{#each targets as target, __key (target.label + ':' + __key)}
					<a
						href={target.href()}
						target="_blank"
						rel="noreferrer"
						class="group relative flex h-20 flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-white/[0.05] bg-white/[0.02] transition duration-300 ease-[cubic-bezier(0.25,1,0.5,1)] hover:-translate-y-0.5 hover:border-white/[0.12] hover:bg-white/[0.06] hover:shadow-lg hover:shadow-black/50"
					>
						<div
							class="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
							style="background: radial-gradient(circle at top, rgba(255,255,255,0.05) 0%, transparent 60%);"
						></div>
						<div
							class="relative z-10 flex flex-col items-center gap-2 text-gray-400 transition-colors duration-300 group-hover:text-white"
						>
							{#if target.label === 'X'}
								<svg viewBox="0 0 24 24" fill="currentColor" class="size-6" aria-hidden="true"
									><path
										d="M18.9 2H22l-6.8 7.8L23 22h-6.3l-4.9-6.4L6.2 22H3l7.3-8.3L2.4 2h6.4l4.4 5.9L18.9 2Zm-1.1 18h1.7L7.3 3.8H5.5L17.8 20Z"
									/></svg
								>
							{:else if target.label === 'Facebook'}
								<svg viewBox="0 0 24 24" fill="currentColor" class="size-6" aria-hidden="true"
									><path
										d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.7l-.4 2.9h-2.3v7A10 10 0 0 0 22 12Z"
									/></svg
								>
							{:else if target.label === 'WhatsApp'}
								<svg viewBox="0 0 24 24" fill="currentColor" class="size-6" aria-hidden="true"
									><path
										d="M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-1-.3-1.8-.7-3-1.3-5-4.4-5.1-4.6-.2-.2-1.2-1.6-1.2-3s.7-2.1 1-2.4c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2c.1.2.1.4 0 .6l-.4.5-.4.5c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.7-.1l.9-1c.2-.2.4-.2.6-.1l2 1c.2.1.4.2.4.3.1.1.1.6-.1 1.2Z"
									/></svg
								>
							{:else}
								<svg viewBox="0 0 24 24" fill="currentColor" class="size-6" aria-hidden="true"
									><path
										d="M21.9 4.3 18.9 19c-.2 1-.8 1.2-1.7.8l-4.6-3.4-2.2 2.1c-.2.3-.5.4-.9.4l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.2 12.8 1.7 11.4c-1-.3-1-1 .2-1.4l19.2-7.4c.8-.3 1.5.2 1.2 1.7Z"
									/></svg
								>
							{/if}
							<span class="text-[.62rem] font-bold uppercase tracking-[0.18em]">{target.label}</span
							>
						</div>
					</a>
				{/each}
			</div>
			<div class="flex items-center gap-2">
				<button
					type="button"
					onclick={copyLink}
					class="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-black transition hover:brightness-110"
				>
					Copy Link
				</button>
				<button
					type="button"
					onclick={onclose}
					class="flex h-10 items-center justify-center rounded-lg border border-white/[0.08] px-4 text-sm font-semibold text-gray-300 transition hover:bg-white/[0.06] hover:text-white"
				>
					Close
				</button>
			</div>
		</div>
	</div>
{/if}
