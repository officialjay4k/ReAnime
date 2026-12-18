<script lang="ts">
	import { get, post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	let {
		targetType,
		targetId,
		title = 'Comments'
	}: {
		targetType: 'anime' | 'episode' | 'news' | 'post';
		targetId: string;
		title?: string;
	} = $props();

	let items = $state<any[]>([]);
	let total = $state(0);
	let page = $state(1);
	let loading = $state(true);
	let body = $state('');
	let sending = $state(false);
	let spoiler = $state(false);
	const SORTS = [
		{ value: 'best', label: 'Best' },
		{ value: 'new', label: 'Newest' },
		{ value: 'old', label: 'Oldest' }
	] as const;
	let sort = $state<'best' | 'new' | 'old'>('new');
	let liked = $state<string[]>([]);
	let editingId = $state<string | null>(null);
	let editBody = $state('');

	function startEdit(comment: any) {
		editingId = comment.id;
		editBody = comment.body;
	}

	async function saveEdit() {
		if (!editingId || !editBody.trim()) return;
		const res = await fetch(`/api/v1/anime/comment/${editingId}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ body: editBody })
		}).catch(() => null);
		if (!res?.ok) {
			toasts.push('Comment', 'Could not save that edit.', 'error');
			return;
		}
		const data = await res.json().catch(() => null);
		items = items.map((c) =>
			c.id === editingId ? { ...c, ...(data?.comment ?? { body: editBody }) } : c
		);
		editingId = null;
	}

	async function removeComment(comment: any) {
		const res = await fetch(`/api/v1/anime/comment/${comment.id}`, { method: 'DELETE' }).catch(
			() => null
		);
		if (!res?.ok) {
			toasts.push('Comment', 'Could not delete that comment.', 'error');
			return;
		}
		items = items.filter((c) => c.id !== comment.id && c.parent_id !== comment.id);
		total = Math.max(0, total - 1);
	}

	const path = $derived(
		targetType === 'anime'
			? `/api/v1/anime/${targetId}/comments`
			: targetType === 'news'
				? `/api/v1/news/${targetId}/comments`
				: `/api/v1/anime/comments/${targetId}/${targetType === 'episode' ? '1' : '0'}`
	);

	async function load() {
		loading = true;
		try {
			const res = await get<{ comments: any[]; total: number }>(`${path}?page=${page}`);
			items = page === 1 ? res.comments : [...items, ...res.comments];
			total = res.total;
		} catch {
			items = [];
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void path;
		page = 1;
		void load();
	});

	const sorted = $derived(
		sort === 'best'
			? [...items].sort((a, b) => b.likes - a.likes)
			: sort === 'old'
				? [...items].reverse()
				: items
	);

	async function send() {
		if (!session.user) {
			toasts.push('Sign in', 'Sign in to join the conversation.', 'error');
			return;
		}
		if (!body.trim()) return;
		sending = true;
		try {
			const res = await post<{ comment: any }>('/api/v1/anime/comment', {
				targetType,
				targetId,
				body: body.trim(),
				spoiler
			});
			items = [res.comment, ...items];
			total += 1;
			body = '';
			spoiler = false;
		} catch {
			toasts.push('Comment', 'Could not post that.', 'error');
		} finally {
			sending = false;
		}
	}

	async function like(id: string) {
		const on = !liked.includes(id);
		liked = on ? [...liked, id] : liked.filter((x) => x !== id);
		items = items.map((c) => (c.id === id ? { ...c, likes: c.likes + (on ? 1 : -1) } : c));
		await post('/api/v1/anime/comment/like', { id, like: on }).catch(() => {});
	}
</script>

	<section class="@container flex w-full flex-col" style="--thread-base: #000">
		<div class="flex items-center justify-between border-b border-zinc-800/50 bg-black p-4">
			<div class="flex items-center">
				<h2 class="text-xl font-bold text-zinc-100">{title.toUpperCase()}</h2>
				<span class="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-black">{total}</span>
			</div>
			<div class="hidden space-x-2 sm:flex">
				{#each SORTS as option (option.value)}
					<button
						class="flex items-center gap-1.5 rounded-md px-3 py-1 text-sm transition-colors disabled:opacity-70 {sort ===
						option.value
							? 'bg-primary text-black'
							: 'text-zinc-400 hover:text-white'}"
						onclick={() => (sort = option.value)}
					>
						{option.label}
					</button>
				{/each}
			</div>
			<div class="custom-dropdown-container relative flex sm:hidden">
				<button
					class="flex items-center gap-1.5 rounded-md bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 transition-colors hover:bg-zinc-700"
					onclick={() => (sort = sort === 'best' ? 'new' : sort === 'new' ? 'old' : 'best')}
				>
					<span class="capitalize">{sort === 'best' ? 'best' : sort === 'new' ? 'newest' : 'oldest'}</span>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"
						><path d="m6 9 6 6 6-6" /></svg
					>
				</button>
			</div>
		</div>
		<div class="flex-1 bg-black">
			<div class="space-y-4 p-4 pt-4">
				<div class="rounded-lg bg-zinc-900/50 p-2">
					<p class="text-xs text-zinc-500 italic">
						Please leave a comment and share your thoughts, it makes the site even more lively! Just
						remember to properly read the <a
							href="/guidelines"
							class="text-primary/80 underline underline-offset-2 transition-colors hover:text-primary"
							>community guidelines</a
						> first. 😊
					</p>
				</div>
				<div class="flex items-center justify-between">
					<h2 class="text-sm font-normal text-zinc-400">{total} comments</h2>
					<div class="flex items-center gap-3"></div>
				</div>

		<div class="flex gap-3">
		<img
			src={session.user?.pfp || '/rover.jpg'}
			alt=""
			class="size-8 shrink-0 rounded-full border border-white/10 bg-zinc-800 object-cover"
		/>
		<div class="min-w-0 flex-1">
			<textarea
				bind:value={body}
				rows="2"
				placeholder={session.user ? 'Add a comment…' : 'Sign in to comment'}
				class="w-full resize-y rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-primary/60"
			></textarea>
			<div class="mt-2 flex items-center justify-between">
				<label class="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500">
					<input type="checkbox" bind:checked={spoiler} class="size-3.5 accent-primary" />
					Spoiler
				</label>
				<button
					class="rounded bg-primary px-3 py-1.5 text-xs font-bold text-black transition hover:brightness-110 disabled:opacity-50"
					disabled={sending || !body.trim()}
					onclick={send}
				>
					{sending ? 'Posting…' : 'Post'}
				</button>
			</div>
		</div>
	</div>

	{#if loading && !items.length}
		<div class="space-y-3">
			{#each Array(3) as _}
				<div class="flex animate-pulse gap-3">
					<div class="size-8 rounded-full bg-white/5"></div>
					<div class="flex-1 space-y-2">
						<div class="h-2.5 w-24 rounded bg-white/5"></div>
						<div class="h-2.5 w-full rounded bg-white/5"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if !sorted.length}
		<p class="py-6 text-center text-xs text-zinc-500">No comments yet. Be the first.</p>
	{:else}
		<ul class="space-y-4">
			{#each sorted as comment (comment.id)}
				<li class="flex gap-3">
					<img
						src={comment.author_avatar || '/rover.jpg'}
						alt=""
						class="size-8 shrink-0 rounded-full border border-white/10 bg-zinc-800 object-cover"
					/>
					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-2 text-xs">
							<a href={`/@${comment.author}`} class="font-semibold text-zinc-200 hover:text-primary"
								>{comment.author}</a
							>
							<span class="rounded bg-white/5 px-1 text-[10px] text-zinc-500"
								>Lv {comment.author_level}</span
							>
							<span class="text-zinc-600">{comment.time}</span>
							{#if comment.pinned}<span class="text-primary">pinned</span>{/if}
						</div>
						{#if editingId === comment.id}
							<div class="mt-1">
								<textarea
									class="w-full rounded-lg border border-white/10 bg-black/40 p-2 text-sm text-zinc-200"
									rows="3"
									bind:value={editBody}
								></textarea>
								<div class="mt-1.5 flex gap-2 text-[11px]">
									<button class="font-bold text-primary" onclick={saveEdit}>Save</button>
									<button class="text-zinc-500 hover:text-white" onclick={() => (editingId = null)}
										>Cancel</button
									>
								</div>
							</div>
						{:else}
							<p class="mt-1 text-sm leading-relaxed break-words text-zinc-300">
								{#if comment.spoiler && !liked.includes('reveal-' + comment.id)}
									<button
										class="rounded bg-white/5 px-2 py-1 text-xs text-zinc-400 hover:text-white"
										onclick={() => (liked = [...liked, 'reveal-' + comment.id])}
										>Spoiler — click to reveal</button
									>
								{:else}
									{comment.body}
								{/if}
							</p>
						{/if}
						<div class="mt-1.5 flex items-center gap-3 text-[11px] text-zinc-500">
							<button
								class="flex items-center gap-1 transition-colors hover:text-primary {liked.includes(
									comment.id
								)
									? 'text-primary'
									: ''}"
								onclick={() => like(comment.id)}
								aria-pressed={liked.includes(comment.id)}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="size-3.5"
									aria-hidden="true"><use href="#pr-icon-heart"></use></svg
								>
								{comment.likes}
							</button>
							<button class="hover:text-white">Reply</button>
							{#if session.user && session.user.id === comment.author_id}
								<button class="hover:text-white" onclick={() => startEdit(comment)}>Edit</button>
								<button class="hover:text-red-400" onclick={() => removeComment(comment)}
									>Delete</button
								>
							{/if}
						</div>
					</div>
				</li>
			{/each}
		</ul>

		{#if items.length < total}
			<button
				class="mt-4 w-full rounded-lg border border-white/10 py-2 text-xs font-semibold text-zinc-400 transition-colors hover:text-white"
				onclick={() => {
					page += 1;
					void load();
				}}
			>
				Load more
			</button>
		{/if}
	{/if}
			</div>
		</div>
</section>
