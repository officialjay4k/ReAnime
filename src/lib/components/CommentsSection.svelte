<script lang="ts">
	import { get, post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import RankedName from '$lib/components/RankedName.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import RankTag from '$lib/components/RankTag.svelte';
	import Markdown from '$lib/components/Markdown.svelte';
	import '$lib/vendor/rank-tag.css';
	import '$lib/vendor/ranked-name.css';

	let {
		targetType,
		targetId,
		episode = 1,
		title = 'Comments',
		embedded = false
	}: {
		targetType: 'anime' | 'episode' | 'news' | 'post';
		targetId: string;
		episode?: number | string;
		title?: string;
		embedded?: boolean;
	} = $props();

	const RANK_COLORS: [number, string][] = [
		[100, '#dbeafe'],
		[80, '#fbbf24'],
		[70, '#d946ef'],
		[60, '#ef4444'],
		[50, '#10b981'],
		[40, '#14b8a6'],
		[30, '#eab308'],
		[20, '#06b6d4'],
		[10, '#f97316'],
		[0, '#a3e635']
	];
	const rankColor = (level = 1) => RANK_COLORS.find(([min]) => level >= min)?.[1] ?? '#a3e635';

	let replyingTo = $state<string | null>(null);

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
	let disliked = $state<string[]>([]);
	let editingId = $state<string | null>(null);
	let openMenu = $state<string | null>(null);
	let editBody = $state('');
	let area = $state<HTMLTextAreaElement | null>(null);
	let preview = $state(false);

	/**
	 * A toolbar button lights up while its marker sits around the caret, so Bold and
	 * Italic answer for their own text instead of riding on the spoiler toggle.
	 */
	function marked(marker: string): boolean {
		const el = area;
		if (!el) return false;
		const start = el.selectionStart ?? 0;
		const end = el.selectionEnd ?? start;
		if (body.slice(Math.max(0, start - marker.length), start) !== marker) return false;
		return body.slice(end, end + marker.length) === marker;
	}

	/** Bold, italic and spoiler wrap the selection the way the reference's toolbar does. */
	function wrap(marker: string) {
		const el = area;
		if (!el) return;
		const start = el.selectionStart ?? body.length;
		const end = el.selectionEnd ?? body.length;
		const picked = body.slice(start, end);
		body = `${body.slice(0, start)}${marker}${picked}${marker}${body.slice(end)}`;
		requestAnimationFrame(() => {
			el.focus();
			el.setSelectionRange(start + marker.length, end + marker.length);
		});
	}

	/**
	 * The reference puts "Insert Image" between the inline spoiler and the
	 * whole-comment toggle. It leaves the address selected so the next paste lands
	 * where the picture belongs.
	 */
	function insertImage() {
		const el = area;
		if (!el) return;
		const start = el.selectionStart ?? body.length;
		const end = el.selectionEnd ?? start;
		const stub = '![](https://)';
		body = `${body.slice(0, start)}${stub}${body.slice(end)}`;
		requestAnimationFrame(() => {
			el.focus();
			el.setSelectionRange(start + 4, start + 12);
		});
	}

	function cancelDraft() {
		body = '';
		spoiler = false;
		preview = false;
	}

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
		targetType === 'episode'
			? `/api/v1/anime/comments/${targetId}/${episode}`
			: targetType === 'anime'
				? `/api/v1/anime/${targetId}/comments`
				: targetType === 'news'
					? `/api/v1/news/${targetId}/comments`
					: `/api/v1/community/posts/${targetId}/comments`
	);

	/** Upstream returns roots with their replies nested; the list below stays flat. */
	const flatten = (rows: any[]) => rows.flatMap((c) => [c, ...(c.replies ?? [])]);

	async function load() {
		loading = true;
		try {
			const res = await get<{ comments: any[]; total: number }>(
				`${path}${path.includes('?') ? '&' : '?'}page=${page}&sort=${sort}`
			);
			const rows = flatten(res.comments ?? []);
			items = page === 1 ? rows : [...items, ...rows];
			total = res.total;
			liked = [
				...new Set([
					...liked.filter((x) => x.startsWith('reveal-')),
					...items.filter((c) => c.user_like).map((c) => c.id)
				])
			];
		} catch {
			items = [];
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void path;
		void sort;
		page = 1;
		void load();
	});
	const ordered = $derived(
		sort === 'best'
			? [...items].sort((a, b) => b.likes - a.likes)
			: sort === 'old'
				? [...items].reverse()
				: items
	);

	// Thread pages mount rows as they scroll into view, so the first paint stays
	// short like upstream's; non-embedded sections render the whole thread.
	let mounted = $state(embedded ? 4 : Number.POSITIVE_INFINITY);
	const sorted = $derived(ordered.slice(0, mounted));

	function grow(node: HTMLElement) {
		if (!embedded) return;
		const io = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting))
					mounted = Math.min(mounted + 2, ordered.length);
			},
			{ rootMargin: '0px' }
		);
		io.observe(node);
		return { destroy: () => io.disconnect() };
	}

	async function send() {
		if (!session.user) {
			toasts.push('Sign in', 'Sign in to join the conversation.', 'error');
			return;
		}
		if (!body.trim()) return;
		sending = true;
		const parent = replyingTo;
		try {
			const res = await post<{ comment: any }>('/api/v1/anime/comment', {
				targetType,
				targetId,
				// The list endpoint filters by episode, so the write has to name it or
				// the comment is filed where nothing reads.
				episode: targetType === 'episode' ? Number(episode) : undefined,
				parentId: parent ?? undefined,
				body: body.trim(),
				spoiler
			});
			if (parent) {
				// `items` is already flattened, so the answer slots in behind its parent
				// instead of opening a new top-level row.
				const at = items.findIndex((c) => c.id === parent);
				const next = [...items];
				next.splice(at < 0 ? next.length : at + 1, 0, res.comment);
				items = next;
			} else {
				items = [res.comment, ...items];
				total += 1;
			}
			body = '';
			spoiler = false;
			replyingTo = null;
		} catch {
			toasts.push('Comment', 'Could not post that.', 'error');
		} finally {
			sending = false;
		}
	}

	async function vote(id: string, want: 'like' | 'dislike') {
		const current = liked.includes(id) ? 'like' : disliked.includes(id) ? 'dislike' : 'none';
		const next = current === want ? 'none' : want;
		const before = { liked: [...liked], disliked: [...disliked] };
		liked = next === 'like' ? [...liked, id] : liked.filter((x) => x !== id);
		disliked = next === 'dislike' ? [...disliked, id] : disliked.filter((x) => x !== id);
		try {
			const res = await post<{
				likes: number;
				dislikes: number;
				user_like: boolean;
				isUnliked: boolean;
			}>('/api/v1/anime/comment/like', { id, likeState: next });
			liked = res.user_like ? [...new Set([...liked, id])] : liked.filter((x) => x !== id);
			disliked = res.isUnliked ? [...new Set([...disliked, id])] : disliked.filter((x) => x !== id);
			items = items.map((c) =>
				c.id === id ? { ...c, likes: res.likes, dislikes: res.dislikes } : c
			);
		} catch {
			liked = before.liked;
			disliked = before.disliked;
			toasts.push('Comment', 'Could not save that vote.', 'error');
		}
	}
</script>

<section class="@container flex w-full flex-col" style="--thread-base: #000">
	<div
		class="flex items-center justify-between border-b border-zinc-800/50 p-4 {embedded
			? 'bg-transparent'
			: 'bg-black'}"
	>
		<div class="flex items-center">
			<h2 class="text-xl font-bold text-zinc-100 uppercase">{title}</h2>
			<span class="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-black"
				>{total}</span
			>
		</div>
		<div class="hidden space-x-2 sm:flex">
			{#each SORTS as option, __key (option.value + ':' + __key)}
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
				<span class="capitalize"
					>{sort === 'best' ? 'best' : sort === 'new' ? 'newest' : 'oldest'}</span
				>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					class="size-4"
					aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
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
				<a
					class="relative h-10 w-10 flex-shrink-0"
					href={session.user ? `/@${session.user.username}` : '/?auth=login'}
				>
					<span
						class="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-zinc-800 text-zinc-400"
					>
						<img
							src={session.user?.pfp || '/rover.jpg'}
							alt="Profile"
							class="h-full w-full object-cover"
						/>
					</span>
				</a>
				<div class="relative flex-1">
					{#if replyingTo}
						{@const target =
							items.find((c) => c.id === replyingTo) ??
							items.flatMap((c) => c.replies ?? []).find((r: any) => r.id === replyingTo)}
						<div class="mb-2 flex items-center gap-2 text-xs text-zinc-400">
							<span>
								Replying to
								<span class="font-bold text-primary">@{target?.author ?? 'this comment'}</span>
							</span>
							<button
								type="button"
								class="text-zinc-500 transition-colors hover:text-white"
								aria-label="Cancel reply"
								onclick={() => (replyingTo = null)}>✕</button
							>
						</div>
					{/if}
					<textarea
						data-slot="textarea"
						bind:this={area}
						bind:value={body}
						rows="3"
						placeholder="Write your comment..."
						class="field-sizing-content shadow-xs outline-none focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 block min-h-[100px] w-full resize-none rounded-lg border border-zinc-700/50 bg-zinc-800/50 px-3 py-3 text-sm text-zinc-200 transition duration-300 placeholder:text-zinc-500 focus:outline-none focus-visible:border-zinc-700/50 focus-visible:ring-0 focus-visible:ring-offset-0"
					></textarea>
					{#if preview && body.trim()}
						<div
							class="mt-2 rounded-lg border border-zinc-700/50 bg-zinc-900/40 px-3 py-2 text-sm text-zinc-200"
						>
							<Markdown text={body} />
						</div>
					{/if}
					{#if session.user || body.trim()}
						<div class="mt-2 flex items-center justify-between gap-2">
							<div class="flex items-center gap-1">
								<button
									type="button"
									class="tb-btn"
									class:is-on={marked('**')}
									aria-label="Bold"
									title="Bold"
									aria-pressed="false"
									onclick={() => wrap('**')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										><path d="M6 4h8a4 4 0 0 1 0 8H6z" /><path d="M6 12h9a4 4 0 0 1 0 8H6z" /></svg
									>
								</button>
								<button
									type="button"
									class="tb-btn"
									class:is-on={marked('_')}
									aria-label="Italic"
									title="Italic"
									aria-pressed="false"
									onclick={() => wrap('_')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"><path d="M19 4h-9M14 20H5M15 4 9 20" /></svg
									>
								</button>
								<button
									type="button"
									class="tb-btn"
									class:is-on={marked('||')}
									aria-label="Inline Spoiler"
									title="Inline Spoiler"
									onclick={() => wrap('||')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" /><path
											d="m4 20 16-16"
										/></svg
									>
								</button>
								<button
									type="button"
									class="tb-btn"
									aria-label="Insert Image"
									title="Insert Image"
									onclick={insertImage}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										><rect width="18" height="18" x="3" y="3" rx="2" /><circle
											cx="9"
											cy="9"
											r="2"
										/><path d="m21 15-4.5-4.5L7 20" /></svg
									>
								</button>
								<button
									type="button"
									class="tb-btn"
									class:is-on={spoiler}
									aria-label="Whole Comment Spoiler"
									title="Whole Comment Spoiler"
									aria-pressed={spoiler}
									onclick={() => (spoiler = !spoiler)}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										><rect width="18" height="11" x="3" y="11" rx="2" /><path
											d="M7 11V7a5 5 0 0 1 10 0v4"
										/></svg
									>
								</button>
								<button
									type="button"
									class="tb-btn tb-text"
									class:is-on={preview}
									aria-label="Toggle Preview"
									title="Toggle Preview"
									aria-pressed={preview}
									onclick={() => (preview = !preview)}
								>
									Preview
								</button>
							</div>
							<div class="flex items-center gap-2">
								{#if body.trim() || spoiler}
									<button
										type="button"
										class="rounded px-2 py-1.5 text-xs font-bold text-zinc-400 transition hover:text-zinc-200"
										onclick={cancelDraft}
									>
										Cancel
									</button>
								{/if}
								<button
									class="send-btn flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-bold text-black transition hover:brightness-110 disabled:opacity-50"
									disabled={sending || !body.trim()}
									onclick={send}
								>
									{#if sending}
										<svg
											class="send-flake"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											aria-hidden="true"
											><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1" /></svg
										>
									{/if}
									{sending ? 'SENDING' : 'SEND'}
								</button>
							</div>
						</div>
					{/if}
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
				<div class="comment-list space-y-6">
					{#each sorted as comment, __key (comment.id + ':' + __key)}
						<div
							id="comment-{comment.id}"
							class="comment-container group relative rounded-lg transition duration-1000"
						>
							<div class="relative z-10 flex items-start gap-2 @md:gap-3">
								<div class="relative flex-shrink-0">
									<a
										class="block h-6 w-6 transition-transform hover:scale-110 @md:h-8 @md:w-8"
										href={comment.author ? `/@${comment.author}` : '/?auth=login'}
									>
										<Avatar
											src={comment.author_avatar}
											alt={comment.author}
											frame={comment.author_frame}
											size={32}
										/>
									</a>
								</div>
								<div class="min-w-0 flex-1 space-y-1 pt-0.5">
									<div class="flex items-center gap-1.5">
										<a
											class="max-w-[16rem] min-w-0 truncate text-[13px] font-bold text-zinc-200 transition-colors hover:text-primary"
											href={comment.author ? `/@${comment.author}` : '/?auth=login'}
											title={comment.author}
										>
											<RankedName
												name={comment.author ?? 'Guest'}
												color={rankColor(comment.author_level)}
												cls={comment.author_plate ? `rn-th-${comment.author_plate}` : ''}
											/>
										</a>
										<RankTag level={comment.author_level ?? 1} />
										<span class="text-[11px] text-zinc-500" title={comment.time}
											>{comment.clock ?? comment.time}</span
										>
										{#if comment.pinned}
											<span class="text-[11px] text-primary">pinned</span>
										{/if}
									</div>
									<div class="w-full">
										{#if editingId === comment.id}
											<div class="mt-1">
												<textarea
													class="w-full rounded-lg border border-white/10 bg-black/40 p-2 text-sm text-zinc-200"
													rows="3"
													bind:value={editBody}
												></textarea>
												<div class="mt-1.5 flex gap-2 text-[11px]">
													<button class="font-bold text-primary" onclick={saveEdit}>Save</button>
													<button
														class="text-zinc-500 hover:text-white"
														onclick={() => (editingId = null)}>Cancel</button
													>
												</div>
											</div>
										{:else}
											<div
												class="prose dark:prose-invert max-w-none overflow-hidden text-[0.875rem] leading-relaxed break-words text-zinc-200/90 @md:text-[0.93rem]"
												role="button"
												tabindex="0"
											>
												{#if comment.spoiler && !liked.includes('reveal-' + comment.id)}
													<button
														class="rounded bg-white/5 px-2 py-1 text-xs text-zinc-400 hover:text-white"
														onclick={() => (liked = [...liked, 'reveal-' + comment.id])}
														>Spoiler — click to reveal</button
													>
												{:else}
													<p>{comment.body}</p>
												{/if}
											</div>
										{/if}
									</div>
									<div class="flex flex-wrap items-center gap-2 pt-1 @md:gap-4">
										<div class="group flex items-center gap-1 @md:gap-2">
											<button
												class="rounded-full p-1.5 transition duration-300 {liked.includes(
													comment.id
												)
													? 'text-primary'
													: 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}"
												aria-label="Like"
												aria-pressed={liked.includes(comment.id)}
												onclick={() => vote(comment.id, 'like')}
											>
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													class="size-4"
													aria-hidden="true"
													><path
														d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"
													/></svg
												>
											</button>
											{#if comment.likes}<span class="text-xs text-zinc-500">{comment.likes}</span
												>{/if}
											{#if comment.dislikes}<span class="text-xs text-zinc-500"
													>{comment.dislikes}</span
												>{/if}
										</div>
										<div class="group flex items-center gap-1 @md:gap-2">
											<button
												class="rounded-full p-1.5 text-zinc-400 transition duration-300 hover:bg-zinc-800 hover:text-zinc-200"
												aria-label="Dislike"
												aria-pressed={disliked.includes(comment.id)}
												onclick={() => vote(comment.id, 'dislike')}
											>
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													class="size-4"
													aria-hidden="true"
													><path
														d="M17 14V2M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"
													/></svg
												>
											</button>
										</div>
										<button
											class="flex items-center gap-1 text-xs font-bold text-zinc-400 transition-colors hover:text-zinc-200"
											onclick={() => {
												replyingTo = replyingTo === comment.id ? null : comment.id;
												area?.focus();
											}}
										>
											Reply
										</button>
										<div class="custom-dropdown-container relative ml-auto">
											<button
												class="group/more flex items-center text-zinc-400 transition-colors hover:text-zinc-200"
												aria-expanded={openMenu === comment.id}
												onclick={() => (openMenu = openMenu === comment.id ? null : comment.id)}
											>
												<span
													class="text-xs font-medium tracking-widest group-hover/more:text-zinc-200"
													>••• More</span
												>
											</button>
											{#if openMenu === comment.id && session.user && session.user.id === comment.author_id}
												<div class="mt-1 flex gap-2 text-[11px]">
													<button
														class="text-zinc-400 hover:text-white"
														onclick={() => startEdit(comment)}>Edit</button
													>
													<button
														class="text-red-400 hover:text-red-300"
														onclick={() => removeComment(comment)}>Delete</button
													>
												</div>
											{/if}
										</div>
									</div>
								</div>
							</div>
						</div>
					{/each}
					{#if embedded && mounted < ordered.length}
						<div class="h-px w-full" use:grow aria-hidden="true"></div>
					{/if}
				</div>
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

<style>
	.tb-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 1.75rem;
		min-width: 1.75rem;
		padding: 0 0.375rem;
		border-radius: 0.375rem;
		color: #a1a1aa;
		font-size: 0.6875rem;
		font-weight: 600;
	}
	.tb-btn svg {
		width: 0.875rem;
		height: 0.875rem;
	}
	.tb-btn:hover {
		color: #fff;
		background: rgb(255 255 255 / 0.08);
	}
	.tb-btn.is-on {
		color: var(--primary);
	}
	/* The reference answers a send with a turning snowflake and the word SENDING;
	   outside December the flake would read as a starburst, so it only turns there. */
	.send-flake {
		width: 0.75rem;
		height: 0.75rem;
		animation: send-turn 900ms linear infinite;
	}
	@keyframes send-turn {
		to {
			transform: rotate(360deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.send-flake {
			animation: none;
		}
	}
</style>
