<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import Markdown from '$lib/components/Markdown.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const thread = $derived(data.post ?? data.thread ?? data);
	const comments = $derived(data.comments ?? thread?.comments_list ?? []);

	const timeAgo = (value?: string) => {
		if (!value) return '';
		if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return value;
		const secs = Math.max(1, Math.round((Date.now() - +new Date(value)) / 1000));
		if (secs < 60) return `${secs}s ago`;
		if (secs < 3600) return `${Math.round(secs / 60)}m ago`;
		if (secs < 86400) return `${Math.round(secs / 3600)}h ago`;
		return `${Math.round(secs / 86400)}d ago`;
	};

	let body = $state('');
	let votes = $state(0);
	let voted = $state(false);

	async function reply() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to reply.', 'error');
		if (!body.trim()) return;
		try {
			await post('/api/v1/anime/comment', { targetType: 'post', targetId: thread.id, body });
			body = '';
			toasts.push('Reply', 'Posted.', 'success');
		} catch {
			toasts.push('Reply', 'Could not post that.', 'error');
		}
	}

	function upvote() {
		voted = !voted;
		votes = (thread.votes ?? 0) + (voted ? 1 : 0);
	}
</script>

<svelte:head>
	<title>{thread?.title} — ReAnime Community</title>
</svelte:head>

<article class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<a href="/community" class="mb-4 inline-flex items-center gap-1 text-xs font-semibold text-zinc-400 hover:text-white">← Back to community</a>

	<div class="rounded-xl border border-white/5 bg-white/[0.02] p-5">
		<div class="mb-2 flex items-center gap-2 text-[11px] text-zinc-500">
			{#if thread.flair}<span class="rounded border border-white/10 px-1.5">{thread.flair}</span>{/if}
			<span>u/{thread.author}</span>
			<span>·</span>
			<span>{timeAgo(thread.time)}</span>
			{#if thread.pinned}<span class="rounded bg-primary/15 px-1.5 text-primary">Pinned</span>{/if}
		</div>
		<h1 class="text-xl leading-tight font-black text-white sm:text-2xl">{thread.title}</h1>
		<Markdown class="mt-3 text-sm leading-relaxed text-zinc-300" text={thread.content} />

		<div class="mt-4 flex items-center gap-4 border-t border-white/5 pt-3 text-xs text-zinc-500">
			<button class="flex items-center gap-1 rounded border border-white/10 px-2 py-1 transition-colors hover:text-primary {voted ? 'text-primary' : ''}" onclick={upvote}>
				▲ {votes || thread.votes}
			</button>
			<span>{comments.length} comments</span>
			<span class="ml-auto">{thread.views ?? 0} views</span>
		</div>
	</div>

	<div class="mt-6 flex gap-3">
		<img src={session.user?.pfp || '/placeholder.svg'} alt="" class="size-8 rounded-full border border-white/10 bg-zinc-800 object-cover" />
		<div class="flex-1">
			<textarea bind:value={body} rows="2" placeholder="Add a comment…" class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"></textarea>
			<div class="mt-2 flex justify-end">
				<button class="rounded bg-primary px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40" disabled={!body.trim()} onclick={reply}>Comment</button>
			</div>
		</div>
	</div>

	<ul class="mt-6 space-y-4">
		{#each comments as c (c.id)}
			<li class="flex gap-3">
				<img src={c.author_avatar || c.authorPfp || '/placeholder.svg'} alt="" class="size-8 rounded-full border border-white/10 bg-zinc-800 object-cover" />
				<div>
					<div class="flex items-center gap-2 text-[11px] text-zinc-500">
						<span class="font-semibold text-zinc-300">{c.author_display_name || c.author}</span>
						<span>·</span>
						<span>{timeAgo(c.time ?? c.created_at)}</span>
					</div>
					<Markdown class="mt-1 text-sm leading-relaxed text-zinc-300" text={c.body ?? c.content ?? ''} />
				</div>
			</li>
		{:else}
			<p class="py-6 text-center text-xs text-zinc-500">No comments yet.</p>
		{/each}
	</ul>
</article>
