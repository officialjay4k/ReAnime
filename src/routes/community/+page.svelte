<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let sort = $state(data.sort ?? 'hot');
	let composer = $state(false);
	let title = $state('');
	let content = $state('');

	async function submit() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to post.', 'error');
		if (!title.trim() || !content.trim()) return;
		try {
			await post('/api/v1/community/posts', { title, content });
			location.href = '/community';
		} catch {
			toasts.push('Post', 'Could not publish that post.', 'error');
		}
	}
</script>

<svelte:head>
	<title>Community — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-4xl px-4 pt-20 pb-10">
	<header class="mb-6 flex items-end justify-between">
		<div>
			<h1 class="text-3xl font-black tracking-tight text-white sm:text-4xl">Community</h1>
			<p class="mt-1 text-sm text-zinc-500">Discuss, recommend and argue about anime</p>
		</div>
		<button class="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black transition hover:brightness-110" onclick={() => (composer = !composer)}>
			{composer ? 'Cancel' : 'New post'}
		</button>
	</header>

	{#if composer}
		<div class="mb-6 space-y-2 rounded-xl border border-white/10 bg-[#0a0a0a] p-4">
			<input bind:value={title} placeholder="Title" class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60" />
			<textarea bind:value={content} rows="4" placeholder="What's on your mind?" class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"></textarea>
			<div class="flex justify-end">
				<button class="rounded bg-primary px-4 py-1.5 text-xs font-bold text-black disabled:opacity-40" disabled={!title.trim() || !content.trim()} onclick={submit}>Publish</button>
			</div>
		</div>
	{/if}

	<div class="mb-4 flex items-center gap-1 text-xs font-semibold">
		{#each ['hot', 'new', 'top'] as name}
			<a href="/community?sort={name}" class="rounded px-2.5 py-1 capitalize transition-colors {sort === name ? 'bg-white/10 text-primary' : 'text-zinc-500 hover:text-white'}">{name}</a>
		{/each}
	</div>

	<ul class="space-y-2">
		{#each data.posts ?? [] as item (item.id)}
			<li>
				<a href="/community/{item.slug}" class="flex gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-4 transition-colors hover:border-white/15 hover:bg-white/[0.04]">
					<div class="flex w-9 shrink-0 flex-col items-center text-[11px] font-bold text-zinc-500">
						<span class="text-primary">▲</span>
						<span>{item.votes}</span>
					</div>
					<div class="min-w-0 flex-1">
						<div class="mb-1 flex items-center gap-2 text-[11px] text-zinc-500">
							{#if item.pinned}<span class="rounded bg-primary/15 px-1.5 text-primary">Pinned</span>{/if}
							{#if item.flair}<span class="rounded border border-white/10 px-1.5">{item.flair}</span>{/if}
							<span>u/{item.author}</span>
							<span>·</span>
							<span>{item.time}</span>
						</div>
						<h2 class="text-sm font-bold text-white">{item.title}</h2>
						<p class="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500">{item.content}</p>
						<div class="mt-2 flex items-center gap-4 text-[11px] text-zinc-600">
							<span>{item.comments} comments</span>
							<span>{item.views ?? 0} views</span>
						</div>
					</div>
				</a>
			</li>
		{/each}
	</ul>
</div>
