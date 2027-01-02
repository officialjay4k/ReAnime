<script lang="ts">
	import { get, post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import RankedName from '$lib/components/RankedName.svelte';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import RankTag from '$lib/components/RankTag.svelte';
	import DonatorBadge from '$lib/components/DonatorBadge.svelte';
	import Markdown from '$lib/components/Markdown.svelte';
	import { fly } from 'svelte/transition';
	import { popover } from '$lib/popover.svelte';
	import '$lib/vendor/rank-tag.css';
	import '$lib/vendor/ranked-name.css';
	import { menuGlass } from '$lib/glass';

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
	// The skeleton is a first-paint placeholder only: once a response has landed,
	// a refresh that returns no comments must not flash it back over the empty state.
	let loadedOnce = $state(false);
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
	/** The one menu this section can have up, named in the shared registry so no second popup joins it. */
	const menuId = (id: string) => `comment:${id}`;
	const openMenu = $derived(
		popover.current?.startsWith('comment:') ? popover.current.slice('comment:'.length) : null
	);
	/** Votes in flight, keyed by comment, so a double click cannot race the first answer. */
	let voting = $state<Record<string, boolean>>({});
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
		const apply = (c: any) =>
			c.id === editingId ? { ...c, ...(data?.comment ?? { body: editBody }) } : c;
		items = mapTree(items, apply);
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
		// The row may have become a placeholder that still carries its answers, so the
		// thread is read again rather than guessed at.
		popover.close();
		loading = false;
		await load();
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

	/**
	 * Upstream serves roots with their replies nested, and the thread keeps that shape:
	 * flattening it would lose which row answers which, which is what the connector and
	 * the "View N replies" toggle are drawn from.
	 */
	/** Rebuilds a thread after a change, so a nested row is not left behind. */
	const mapTree = (list: any[], fn: (c: any) => any): any[] =>
		list.map((c) => fn({ ...c, replies: mapTree(c.replies ?? [], fn) }));

	const rowsOf = (roots: any[]): any[] => roots.flatMap((c) => [c, ...rowsOf(c.replies ?? [])]);

	async function load() {
		loading = true;
		try {
			const res = await get<{ comments: any[]; total: number }>(
				`${path}${path.includes('?') ? '&' : '?'}page=${page}&sort=${sort}`
			);
			const roots = res.comments ?? [];
			items = page === 1 ? roots : [...items, ...roots];
			total = res.total;
			// Both directions come back from the server, so a reload shows the vote that
			// was cast instead of forgetting a dislike and offering it again.
			const flat = rowsOf(items);
			liked = [
				...new Set([
					...liked.filter((x) => x.startsWith('reveal-')),
					...flat.filter((c) => c.user_like).map((c) => c.id)
				])
			];
			disliked = [...new Set(flat.filter((c) => c.isUnliked).map((c) => c.id))];
		} catch {
			items = [];
		} finally {
			loading = false;
			loadedOnce = true;
		}
	}

	/** The row a reply hangs off; a reply to a reply still joins the same thread. */
	const rootOf = (id: string | null): string | null => {
		if (!id) return null;
		for (const root of items) {
			if (root.id === id) return root.id;
			if (rowsOf(root.replies ?? []).some((c: any) => c.id === id)) return root.id;
		}
		return id;
	};

	let repliesOpen = $state<Record<string, boolean>>({});

	/**
	 * The reference stamps a comment with the short form ("1s ago", "4m ago") and
	 * keeps it counting, so a page left open shows a comment ageing instead of the
	 * time it happened to be printed at.
	 */
	let clock = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (clock = Date.now()), 1000);
		return () => clearInterval(id);
	});

	function relativeTime(iso?: string): string {
		if (!iso) return '';
		const seconds = Math.max(0, Math.round((clock - new Date(iso).getTime()) / 1000));
		if (seconds < 60) return `${seconds}s ago`;
		const minutes = Math.floor(seconds / 60);
		if (minutes < 60) return `${minutes}m ago`;
		const hours = Math.floor(minutes / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d ago`;
		const weeks = Math.floor(days / 7);
		if (weeks < 5) return `${weeks}w ago`;
		const months = Math.floor(days / 30);
		if (months < 12) return `${months}mo ago`;
		return `${Math.floor(days / 365)}y ago`;
	}

	async function reportComment(comment: any) {
		popover.close();
		if (!session.user) {
			toasts.push('Sign in', 'Sign in to report a comment.', 'error');
			return;
		}
		try {
			await post('/api/v1/reports', {
				anime_id: targetType === 'episode' ? targetId : '',
				episode: targetType === 'episode' ? String(episode) : '',
				server: '',
				reason: 'comment',
				details: `Reported ${comment.author ?? 'a member'}'s comment`,
				meta: `comment:${comment.id}`
			});
			toasts.push('Reported', 'Thanks — a moderator will take a look.', 'success');
		} catch {
			toasts.push('Report', 'Could not send that report.', 'error');
		}
	}

	/** A click anywhere outside the open menu puts it away, and so does Escape. */
	function closeMenus(event: MouseEvent) {
		if (!popover.current?.startsWith('comment:')) return;
		const el = event.target as HTMLElement | null;
		if (el?.closest('.custom-dropdown-container, [role="menu"]')) return;
		popover.close();
	}

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key === 'Escape' && popover.current?.startsWith('comment:')) {
			event.stopPropagation();
			const trigger = document.querySelector<HTMLElement>(
				'[aria-haspopup="menu"][aria-expanded="true"]'
			);
			popover.close();
			trigger?.focus();
		}
	}

	// Keyed on what actually changes the result: re-running on every parent update
	// reset the page and flashed the skeleton back in.
	let lastKey = '';
	$effect(() => {
		const key = `${path}|${sort}`;
		if (key === lastKey) return;
		lastKey = key;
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
	let mounted = $state(Number.POSITIVE_INFINITY);
	const sorted = $derived(ordered);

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
		const root = rootOf(parent);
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
				// The answer hangs off its row, and the rows above it open so it is seen.
				const attach = (list: any[]): any[] =>
					list.map((c) =>
						c.id === parent
							? {
									...c,
									reply_count: (c.reply_count ?? 0) + 1,
									replies: [...(c.replies ?? []), res.comment]
								}
							: { ...c, replies: attach(c.replies ?? []) }
					);
				items = attach(items);
				repliesOpen = {
					...repliesOpen,
					[parent]: true,
					...(root && root !== parent ? { [root]: true } : {})
				};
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
		if (voting[id]) return;
		const current = liked.includes(id) ? 'like' : disliked.includes(id) ? 'dislike' : 'none';
		const next = current === want ? 'none' : want;
		const before = { liked: [...liked], disliked: [...disliked] };
		voting = { ...voting, [id]: true };
		liked = next === 'like' ? [...liked, id] : liked.filter((x) => x !== id);
		disliked = next === 'dislike' ? [...disliked, id] : disliked.filter((x) => x !== id);
		try {
			const res = await post<{
				likes: number;
				dislikes: number;
				user_like: boolean;
				isUnliked: boolean;
			}>('/api/v1/anime/comment/like', { id, likeState: next });
			// The answer is the truth: one vote per person, either direction or neither.
			liked = res.user_like ? [...new Set([...liked, id])] : liked.filter((x) => x !== id);
			disliked = res.isUnliked ? [...new Set([...disliked, id])] : disliked.filter((x) => x !== id);
			const apply = (c: any) =>
				c.id === id ? { ...c, likes: res.likes, dislikes: res.dislikes } : c;
			items = mapTree(items, (c) => apply(c));
		} catch {
			liked = before.liked;
			disliked = before.disliked;
			toasts.push('Comment', 'Could not save that vote.', 'error');
		} finally {
			const { [id]: _done, ...rest } = voting;
			voting = rest;
		}
	}
</script>

<svelte:window onclick={closeMenus} onkeydown={closeOnEscape} />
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
							class="prose dark:prose-invert mt-2 max-w-none rounded-lg border border-zinc-700/50 bg-zinc-900/40 px-3 py-2 text-[0.875rem] leading-relaxed break-words text-zinc-200/90 @md:text-[0.93rem]"
						>
							<Markdown text={body} />
						</div>
					{/if}
					{#if session.user || body.trim()}
						<div class="mt-2 flex flex-wrap items-center justify-between gap-2">
							<div class="flex min-w-0 flex-wrap items-center gap-1">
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

			{#if loading && !items.length && !loadedOnce}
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
						{@render commentRow(comment, 0)}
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
	{#snippet commentRow(comment: any, depth = 0)}
		<div
			id="comment-{comment.id}"
			class="comment-container group relative rounded-lg transition duration-1000"
			class:z-20={openMenu === comment.id}
		>
			{#if (comment.replies ?? []).length && depth < 2}
				<div
					class="absolute top-8 bottom-0 left-[0.75rem] z-0 w-px bg-zinc-800/80 @md:left-[1rem]"
				></div>
			{/if}
			<div
				class="relative z-10 flex items-start gap-2 @md:gap-3"
				class:z-30={openMenu === comment.id}
				data-row
			>
				<div class="relative flex-shrink-0">
					{#if comment.deleted}
						<span
							class="grid h-6 w-6 place-items-center rounded-full border border-dashed border-zinc-700 bg-zinc-900 text-zinc-500 @md:h-8 @md:w-8"
							aria-hidden="true"
						>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								class="h-3 w-3"><path d="M5 12h14" /></svg
							>
						</span>
					{:else}
						<div class="relative h-6 w-6 shrink-0 @md:h-8 @md:w-8">
							{#if comment.author_effect}<ProfileEffect
									id={comment.author_effect}
									layer="behind"
								/>{/if}
							<a
								class="relative block h-full w-full overflow-hidden rounded-full transition-transform hover:scale-110"
								href={comment.author ? `/@${comment.author}` : '/?auth=login'}
							>
								<Avatar
									src={comment.author_avatar}
									alt={comment.author}
									frame={comment.author_frame}
									size={32}
									class="rounded-full"
								/>
							</a>
						</div>
					{/if}
				</div>
				<div class="min-w-0 flex-1 space-y-1 pt-0.5">
					<div class="flex items-center gap-1.5">
						{#if comment.deleted}
							<span class="min-w-0 shrink truncate text-[13px] font-semibold text-zinc-500"
								>deleted</span
							>
						{:else}
							<a
								class="min-w-0 max-w-[16rem] shrink truncate text-[13px] font-bold text-zinc-200 transition-colors hover:text-primary"
								href={comment.author ? `/@${comment.author}` : '/?auth=login'}
								title={comment.author}
							>
								<RankedName
									name={comment.author ?? 'Guest'}
									level={comment.author_level ?? 1}
									color={rankColor(comment.author_level)}
									cls={comment.author_plate ? `rn-th-${comment.author_plate}` : ''}
								/>
							</a>
							<RankTag level={comment.author_level ?? 1} />
							{#if comment.author_donator}<DonatorBadge />{/if}
						{/if}
						<span class="shrink-0 text-[11px] whitespace-nowrap text-zinc-500"
							>{relativeTime(comment.created_at)}</span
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
									<button class="text-zinc-500 hover:text-white" onclick={() => (editingId = null)}
										>Cancel</button
									>
								</div>
							</div>
						{:else}
							<div
								class="prose dark:prose-invert max-w-none overflow-hidden text-[0.875rem] leading-relaxed break-words text-zinc-200/90 @md:text-[0.93rem]"
								role="button"
								tabindex="0"
							>
								{#if comment.deleted}
									<p class="text-[0.875rem] italic text-zinc-600 select-none">deleted comment</p>
								{:else if comment.spoiler && !liked.includes('reveal-' + comment.id)}
									<button
										class="rounded bg-white/5 px-2 py-1 text-xs text-zinc-400 hover:text-white"
										onclick={() => (liked = [...liked, 'reveal-' + comment.id])}
										>Spoiler — click to reveal</button
									>
								{:else}
									<Markdown text={comment.body} />
								{/if}
							</div>
						{/if}
					</div>
					{#if !comment.deleted}
						<div class="flex flex-wrap items-center gap-2 pt-1 @md:gap-4">
							<div class="group flex items-center gap-1 @md:gap-2">
								<button
									class="rounded-full p-1.5 transition duration-300 {liked.includes(comment.id)
										? 'text-primary'
										: 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}"
									aria-label="Like"
									aria-pressed={liked.includes(comment.id)}
									title="Like"
									onclick={() => vote(comment.id, 'like')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-3.5"
										aria-hidden="true"
										><path
											d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"
										></path><path d="M7 10v12"></path></svg
									>
								</button>
								{#if comment.likes}
									<span class="text-xs font-bold transition-colors text-zinc-400"
										>{comment.likes}</span
									>
								{/if}
							</div>
							<div class="group flex items-center gap-1 @md:gap-2">
								<button
									class="rounded-full p-1.5 transition duration-300 {disliked.includes(comment.id)
										? 'text-primary'
										: 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}"
									aria-label="Dislike"
									aria-pressed={disliked.includes(comment.id)}
									title="Dislike"
									onclick={() => vote(comment.id, 'dislike')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="size-3.5"
										aria-hidden="true"
										><path
											d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"
										></path><path d="M17 14V2"></path></svg
									>
								</button>
								{#if comment.dislikes}
									<span class="text-xs font-bold transition-colors text-zinc-400"
										>{comment.dislikes}</span
									>
								{/if}
							</div>
							<button
								class="flex items-center gap-1 text-xs font-bold text-zinc-400 transition-colors hover:text-zinc-200"
								onclick={() => {
									replyingTo = replyingTo === comment.id ? null : comment.id;
									area?.focus();
								}}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									class="h-3.5 w-3.5"
									aria-hidden="true"
									><path d="M20 18v-2a4 4 0 0 0-4-4H4"></path><path d="m9 17-5-5 5-5"></path></svg
								>
								Reply
							</button>
							<div class="custom-dropdown-container relative ml-auto">
								<button
									class="group/more -mr-1 flex items-center rounded-md px-2 py-2 text-zinc-400 transition-colors hover:bg-zinc-800/60 hover:text-zinc-200 focus-visible:bg-zinc-800/60"
									aria-expanded={openMenu === comment.id}
									aria-haspopup="menu"
									onclick={() => popover.toggle(menuId(comment.id))}
								>
									<span class="text-xs font-medium tracking-widest group-hover/more:text-zinc-200"
										>••• More</span
									>
								</button>
								{#if openMenu === comment.id}
									<div
										transition:fly={{ y: -6, duration: 120 }}
										{@attach menuGlass({ radius: 8 })}
										class="lg-frost absolute top-full right-0 z-50 mt-0 min-w-[10.5rem] origin-top-right rounded-lg border border-zinc-800 bg-zinc-950 p-1 shadow-xl"
										role="menu"
									>
										{#if session.user && session.user.id === comment.author_id}
											<button
												class="dropdown-item"
												role="menuitem"
												onclick={() => {
													popover.close();
													startEdit(comment);
												}}
											>
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round"
													class="h-3.5 w-3.5"
													aria-hidden="true"
													><path d="M12 20h9"></path><path
														d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
													></path></svg
												>
												Edit
											</button>
											<button
												class="dropdown-item dropdown-danger"
												role="menuitem"
												onclick={() => removeComment(comment)}
											>
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round"
													class="h-3.5 w-3.5"
													aria-hidden="true"
													><path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path
														d="m19 6-1 14H6L5 6"
													></path></svg
												>
												Delete
											</button>
										{:else}
											<button
												class="dropdown-item dropdown-danger"
												role="menuitem"
												onclick={() => reportComment(comment)}
											>
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round"
													class="h-3.5 w-3.5"
													aria-hidden="true"
													><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1Z"
													></path><path d="M4 22v-7"></path></svg
												>
												Report
											</button>
										{/if}
									</div>
								{/if}
							</div>
						</div>
					{/if}
				</div>
			</div>
			{#if (comment.replies ?? []).length}
				<div
					class="relative pt-2 {depth < 2
						? 'ml-[0.75rem] pl-3 @md:ml-[1rem] @md:pl-6'
						: 'ml-0 pl-0'}"
				>
					<div class="space-y-4">
						<div class="relative pt-2">
							<div
								class="thread-mask absolute -top-[1.2rem] bottom-0 -left-4 z-0 w-2 @md:-left-8 @md:w-6"
							></div>
							<div
								class="absolute -top-[1.2rem] -left-3 z-0 h-[2.2rem] w-3 rounded-bl-xl border-b border-l border-zinc-800/80 @md:-left-6 @md:w-6"
							></div>
							<button
								class="group flex items-center gap-2 text-xs font-bold text-zinc-400 transition-colors hover:text-zinc-200"
								aria-expanded={repliesOpen[comment.id] !== false}
								onclick={() =>
									(repliesOpen = {
										...repliesOpen,
										[comment.id]: repliesOpen[comment.id] === false
									})}
							>
								<div class="h-px w-3 bg-zinc-700 transition-colors group-hover:bg-zinc-400"></div>
								<svg
									viewBox="0 0 20 20"
									fill="currentColor"
									class="h-3 w-3 transition-transform {repliesOpen[comment.id] !== false
										? 'rotate-180'
										: ''}"
									aria-hidden="true"
									><path
										fill-rule="evenodd"
										d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06z"
										clip-rule="evenodd"
									></path></svg
								>
								{repliesOpen[comment.id] !== false ? 'Hide' : 'View'}
								{(comment.replies ?? []).length}
								{(comment.replies ?? []).length === 1 ? 'reply' : 'replies'}
							</button>
						</div>
						{#if repliesOpen[comment.id] !== false}
							{#each comment.replies ?? [] as reply (reply.id)}
								{@render commentRow(reply, depth + 1)}
							{/each}
						{/if}
					</div>
				</div>
			{/if}
		</div>
	{/snippet}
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
