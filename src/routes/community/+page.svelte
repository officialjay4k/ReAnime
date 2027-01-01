<script lang="ts">
	import { rankColor } from '$lib/rank';
	import Avatar from '$lib/components/Avatar.svelte';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import { post } from '$lib/api';
	import RankedName from '$lib/components/RankedName.svelte';
	import RankTag from '$lib/components/RankTag.svelte';
	import DonatorBadge from '$lib/components/DonatorBadge.svelte';
	import { decorUrl } from '$lib/decor';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { renderMarkdown } from '$lib/markdown';
	import { dragScroll } from '$lib/actions/drag-scroll';
	import { menuGlass } from '$lib/glass';

	const TITLE_LIMIT = 50;
	const data = page.data as any;
	const formatCount = (n: number) =>
		n >= 1_000_000
			? `${(n / 1_000_000).toFixed(1)}M`
			: n >= 1000
				? `${(n / 1000).toFixed(1)}k`
				: String(n);
	let more = $state<any[]>([]);
	let pageNo = $state(1);
	let loadingMore = $state(false);
	let exhausted = $state(false);

	// Pagination can hand back a post the first page already showed; the feed keys on id.
	// A published post has to show up without a reload: the page data keeps its
	// own copy, so a fresh first page sits in front of it and the id filter keeps
	// the two from doubling up.
	let fresh = $state<any[]>([]);
	let removed = $state<string[]>([]);
	// A sort chosen after the page loaded replaces the server's first page rather
	// than stacking on top of it, which would show two orders at once.
	let replaced = $state(false);
	let sorting = $state(false);
	const posts = $derived(
		([...fresh, ...(replaced ? [] : [...(data.posts ?? []), ...more])] as any[])
			.filter((p) => !removed.includes(p.id))
			.filter((p, i, all) => all.findIndex((other) => other.id === p.id) === i)
	);
	const pinned = $derived(posts.filter((p) => p.pinned).slice(0, 5));
	const feed = $derived(posts.filter((p) => !p.pinned));

	let sort = $state(data.sort ?? 'new');
	let category = $state('All');
	let title = $state('');
	let content = $state('');
	let composerOpen = $state(false);
	let postingIn = $state('General');
	let pickerOpen = $state(false);
	let previewMode = $state(false);
	let wholeSpoiler = $state(false);
	let bodyEl = $state<HTMLTextAreaElement | null>(null);
	let searchOpen = $state(false);
	let query = $state('');
	let slide = $state(0);

	const categoryNames = [
		'General',
		'News',
		'Recommendations',
		'Art & Media',
		'Discussion',
		'Help & Support',
		'Feedback'
	];

	const realCounts = new Map<string, number>(
		((data.categories ?? []) as any[]).map((c) => [c.name, Number(c.count ?? 0)])
	);
	const countFor = (name: string) => {
		if (name === 'All') return '';
		const real = realCounts.get(name);
		if (real) return formatCount(real);
		const local = posts.filter((p) => p.category === name).length;
		return local ? formatCount(local) : '';
	};

	const categories = $derived([
		{ name: 'All', count: '' },
		...categoryNames.map((name) => ({ name, count: countFor(name) }))
	]);

	const sorts = ['hot', 'new', 'top', 'old'] as const;

	const topics = $derived([
		{ name: 'All Posts', count: '', icon: 'sparkles' },
		...categoryNames.map((name) => ({ name, count: countFor(name), icon: 'hash' }))
	]);

	const topWeek = $derived((data.topWeek ?? []) as any[]);

	const filtered = $derived(
		feed
			.filter((p) => category === 'All' || p.category === category)
			.filter(
				(p) => !query.trim() || `${p.title} ${p.author}`.toLowerCase().includes(query.toLowerCase())
			)
	);

	const visible = $derived(Math.min(3, pinned.length));

	function shift(delta: number) {
		const max = Math.max(0, pinned.length - visible);
		slide = Math.min(max, Math.max(0, slide + delta));
	}

	const feedUrl = (offset: number) =>
		`/api/v1/community/posts?sort=${sort}${data.discuss ? `&anime=${encodeURIComponent(data.discuss)}` : ''}&category=all&limit=10&offset=${offset}`;

	/** Re-reads page one in the order the tab names, dropping every page below it. */
	async function reloadFeed() {
		sorting = true;
		try {
			const res = await fetch(feedUrl(0), { cache: 'no-store' });
			const json = res.ok ? await res.json() : null;
			if (json?.posts) {
				fresh = json.posts;
				replaced = true;
				more = [];
				pageNo = 1;
				exhausted = !json.hasMore;
				removed = [];
			}
		} catch {
			// The feed keeps what it already showed rather than emptying on a blip.
		} finally {
			sorting = false;
		}
	}

	async function selectSort(option: (typeof sorts)[number]) {
		if (option === sort) return;
		sort = option;
		await reloadFeed();
	}

	async function loadMore() {
		if (loadingMore || exhausted) return;
		loadingMore = true;
		try {
			const res = await fetch(feedUrl(pageNo * 10));
			const json = await res.json();
			more = [...more, ...(json.posts ?? [])];
			replaced = true;
			pageNo += 1;
			if (!json.posts?.length || !json.hasMore) exhausted = true;
		} finally {
			loadingMore = false;
		}
	}

	function infinite(node: HTMLElement) {
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) void loadMore();
			},
			{ rootMargin: '600px 0px' }
		);
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	const slugFor = (name: string) =>
		name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '');

	// Bold, italic and inline spoiler wrap the selection in the markdown the
	// same textarea already writes by hand.
	function wrap(open: string, close: string) {
		const el = bodyEl;
		if (!el) return;
		const start = el.selectionStart;
		const end = el.selectionEnd;
		const picked = content.slice(start, end);
		content = content.slice(0, start) + open + picked + close + content.slice(end);
		queueMicrotask(() => {
			el.focus();
			el.setSelectionRange(start + open.length, start + open.length + picked.length);
		});
	}

	function insert(text: string) {
		const el = bodyEl;
		if (!el) return;
		const start = el.selectionStart;
		content = content.slice(0, start) + text + content.slice(el.selectionEnd);
		queueMicrotask(() => {
			el.focus();
			el.setSelectionRange(start + text.length, start + text.length);
		});
	}

	async function submit() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to post.', 'error');
		if (!title.trim() || !content.trim()) return;
		try {
			await post('/api/v1/community/posts', {
				title,
				content: wholeSpoiler ? `||${content}||` : content,
				category: slugFor(postingIn),
				images: [],
				flair: postingIn,
				// Arriving from a title page files the thread against that anime.
				anime: data.discuss ?? undefined,
				pinned: false
			});
			toasts.push('Post created successfully!', 'It is at the top of the feed.', 'default');
			title = '';
			content = '';
			wholeSpoiler = false;
			previewMode = false;
			composerOpen = false;
			const listed = await fetch(
				`/api/v1/community/posts?sort=${sort}${data.discuss ? `&anime=${encodeURIComponent(data.discuss)}` : ''}`,
				{ cache: 'no-store' }
			)
				.then((r) => (r.ok ? r.json() : null))
				.catch(() => null);
			if (listed?.posts) {
				fresh = listed.posts;
				replaced = true;
			}
			await invalidateAll();
		} catch {
			toasts.push('Post', 'Could not publish that post.', 'error');
		}
	}

	let gallery = $state<Record<string, number>>({});

	function shiftGallery(id: string, delta: number, total: number) {
		const next = ((gallery[id] ?? 0) + delta + total) % total;
		gallery = { ...gallery, [id]: next };
	}

	const excerptHtml = (item: any): string => {
		const source = String(item.content ?? '')
			.replace(/!\[[^\]]*\]\([^)\s]+\)/g, '')
			.trim();
		if (!source) return '';
		return item.content_html && !/!\[[^\]]*\]\(/.test(String(item.content ?? ''))
			? item.content_html
			: renderMarkdown(source);
	};

	const mediaUrls = (item: any): string[] =>
		(item.images ?? item.media ?? [])
			.map((entry: any) => (typeof entry === 'string' ? entry : (entry?.url ?? entry?.src)))
			.filter(Boolean);

	async function deleteOwnPost(item: any) {
		const res = await fetch(`/api/v1/community/posts/${item.id}`, { method: 'DELETE' }).catch(
			() => null
		);
		if (!res?.ok) {
			toasts.push('Post', 'Could not delete that post.', 'error');
			return;
		}
		removed = [...removed, item.id];
		toasts.push('Post', 'Post deleted.', 'success');
	}

	async function vote(item: any, direction: 1 | -1) {
		const res = await fetch(`/api/v1/community/posts/${item.id}/vote`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ direction })
		}).catch(() => null);
		if (res?.ok) {
			const body = await res.json();
			item.votes = body.votes ?? item.votes;
			item.user_vote = body.user_vote ?? 0;
		}
	}
</script>

<svelte:head>
	<title>Community - CloudHub</title>
</svelte:head>

{#snippet rankTag(item: any)}
	<RankTag level={item.author_level ?? 1} />
{/snippet}

<div
	class="relative animate-in overflow-hidden pt-20 pb-6 transition-colors duration-500 fade-in slide-in-from-top-4 lg:pt-32 lg:pb-8"
>
	<div
		class="absolute top-0 right-1/4 h-[200px] w-[200px] -translate-y-1/2 rounded-full bg-gradient-to-br from-primary/10 via-primary/5 to-transparent opacity-50 blur-[40px] transition-colors duration-500 lg:h-[500px] lg:w-[500px] lg:blur-[80px]"
	></div>
	<div class="relative z-10 container mx-auto px-4">
		<div class="mx-auto mb-8 flex max-w-2xl flex-col items-center text-center lg:mb-10">
			<div
				class="mb-4 rounded-2xl border border-border/50 bg-primary/10 p-3 shadow-sm transition duration-300 lg:p-4"
			>
				<svg
					aria-hidden="true"
					class="lucide-icon lucide lucide-users h-8 w-8 text-primary transition-colors duration-300 lg:h-10 lg:w-10"
					fill="none"
					height="24"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					viewBox="0 0 24 24"
					width="24"
				>
					<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
					<path d="M16 3.128a4 4 0 0 1 0 7.744" />
					<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
					<circle cx="9" cy="7" r="4" />
				</svg>
			</div>
			<h1
				class="mb-2 px-1 text-2xl font-black tracking-tight text-foreground uppercase italic transition duration-300 lg:mb-4 lg:text-5xl"
			>
				Community <span class="text-primary">Hub</span>
			</h1>
			<p class="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground lg:text-lg">
				Join the discussion, share your art, and connect with fellow anime enthusiasts.
			</p>
		</div>

		{#if pinned.length}
			<div class="mb-4">
				<div class="mb-3 flex items-center justify-center gap-2 px-1 lg:mb-4 lg:justify-start">
					<svg
						aria-hidden="true"
						class="lucide-icon lucide lucide-pin h-4 w-4 lg:h-5 lg:w-5"
						fill="none"
						height="24"
						stroke="currentColor"
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						viewBox="0 0 24 24"
						width="24"
					>
						<path d="M12 17v5" />
						<path
							d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
						/>
					</svg>
					<h2 class="text-xs font-black tracking-wider text-muted-foreground uppercase lg:text-sm">
						Pinned Posts
					</h2>
				</div>
				<div
					aria-roledescription="carousel"
					class="group relative w-full"
					data-slot="carousel"
					role="region"
				>
					<div class="overflow-hidden" data-slot="carousel-content">
						<div
							class="flex -ms-4"
							data-embla-container=""
							style={`transform: translate3d(-${slide * (100 / visible)}%, 0px, 0px); transition: transform .35s cubic-bezier(.4,0,.2,1);`}
						>
							{#each pinned as item, __key (item.id + ':' + __key)}
								<div
									aria-roledescription="slide"
									class="min-w-0 shrink-0 grow-0 basis-full ps-4 pl-4 md:basis-1/2 lg:basis-1/3"
									data-embla-slide=""
									data-slot="carousel-item"
									role="group"
								>
									<a
										class="group relative block h-40 cursor-pointer overflow-hidden rounded-xl border border-border/40 shadow-sm transition duration-300 hover:border-primary/40 hover:shadow-md lg:h-48"
										href={item.href ?? `/community/${item.id}`}
									>
										<div class="absolute inset-0 bg-muted/50">
											<img
												alt={item.title}
												class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
												src={item.cover ?? item.image}
												loading="eager"
											/>
											<div
												class="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent"
											></div>
											<div
												class="pointer-events-none absolute inset-0 bg-[radial-gradient(#00000060_1.5px,transparent_1.5px)] [background-size:12px_12px] opacity-40"
											></div>
										</div>
										<div class="absolute inset-0 flex flex-col justify-end p-5 text-left">
											<div
												class="mb-2 flex items-center gap-2 opacity-95 transition-opacity group-hover:opacity-100"
											>
												<span
													class="inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-zinc-800 bg-zinc-950 px-2 text-[10px] font-bold tracking-wider whitespace-nowrap text-zinc-100 uppercase"
													>{item.category}</span
												>
												<span
													class="inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border-0 bg-amber-500 px-2 text-[10px] font-bold tracking-wider whitespace-nowrap text-amber-950 uppercase shadow-lg"
												>
													<svg
														aria-hidden="true"
														class="lucide-icon lucide lucide-pin h-2.5 w-2.5 fill-current"
														fill="none"
														height="24"
														stroke="currentColor"
														stroke-linecap="round"
														stroke-linejoin="round"
														stroke-width="2"
														viewBox="0 0 24 24"
														width="24"
													>
														<path d="M12 17v5" />
														<path
															d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
														/>
													</svg>
													Pinned</span
												>
											</div>
											<h3
												class="mb-1 line-clamp-2 text-sm leading-tight font-black text-white drop-shadow-sm transition group-hover:opacity-80 lg:text-base"
											>
												{item.title}
											</h3>
											<p class="flex items-center gap-1 text-[10px] font-bold text-zinc-300">
												<span>by</span>
												<span class="hover:text-primary hover:underline">
													<RankedName
														name={item.author_display_name ?? item.author}
														level={item.author_level ?? 1}
														color={item.author_rn_color || rankColor(item.author_level)}
														cls={item.author_rn_class}
														delay={item.author_rn_delay}
													/>
												</span>
											</p>
										</div>
									</a>
								</div>
							{/each}
						</div>
					</div>
					{#if pinned.length > visible}
						<button
							aria-disabled={slide === 0}
							aria-label="Previous slide"
							class="absolute top-1/2 -start-12 left-0 -ml-4 size-7 -translate-y-1/2 touch-manipulation rounded-full border border-border bg-background opacity-50 transition-opacity group-hover:opacity-100 hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
							type="button"
							disabled={slide === 0}
							onclick={() => shift(-1)}
						>
							<svg
								aria-hidden="true"
								class="mx-auto h-4 w-4"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg
							>
						</button>
						<button
							aria-disabled={slide >= pinned.length - visible}
							aria-label="Next slide"
							class="absolute top-1/2 -end-12 right-0 -mr-4 size-7 -translate-y-1/2 touch-manipulation rounded-full border border-border bg-background opacity-50 transition-opacity group-hover:opacity-100 hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
							type="button"
							disabled={slide >= pinned.length - visible}
							onclick={() => shift(1)}
						>
							<svg
								aria-hidden="true"
								class="mx-auto h-4 w-4"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></svg
							>
						</button>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>

<div
	class="container mx-auto animate-in px-4 pb-32 transition-none delay-150 duration-700 fill-mode-both fade-in slide-in-from-bottom-8"
>
	<div class="grid grid-cols-1 gap-8 lg:grid-cols-12">
		<div class="scroll-mt-24 space-y-6 lg:col-span-8">
			<div class="swap">
				{#if searchOpen}
					<div
						class="swap-pane flex items-center gap-2 rounded-xl border border-border bg-card p-3 lg:gap-3 lg:p-4"
					>
						<svg
							aria-hidden="true"
							class="lucide-icon lucide lucide-search ml-1 h-4 w-4 shrink-0 text-muted-foreground lg:h-5 lg:w-5"
							fill="none"
							stroke="currentColor"
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							viewBox="0 0 24 24"><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg
						>
						<input
							aria-label="Search community posts"
							class="h-10 flex-1 border-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
							placeholder="Search posts, authors..."
							bind:value={query}
						/>
						<button
							aria-label="Close search"
							class="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
							type="button"
							onclick={() => {
								searchOpen = false;
								query = '';
							}}
						>
							<svg
								aria-hidden="true"
								class="h-4 w-4 lg:h-5 lg:w-5"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg
							>
						</button>
					</div>
				{:else if !composerOpen}
					<div
						class="swap-pane flex items-center gap-2 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50 lg:gap-3 lg:p-4"
					>
						<button
							type="button"
							class="flex min-w-0 flex-1 cursor-text items-center gap-2 text-left lg:gap-3"
							onclick={() => (composerOpen = true)}
						>
							<div
								class="relative flex size-8 h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm text-muted-foreground lg:h-10 lg:w-10"
							>
								{#if session.user?.pfp}
									<img
										alt={session.user.username}
										class="h-full w-full object-cover"
										src={session.user.pfp}
									/>
								{:else}
									<span aria-hidden="true">?</span>
									<span class="sr-only">{session.user?.username ?? 'Guest'}</span>
								{/if}
							</div>
							<div
								class="pointer-events-none flex h-10 flex-1 items-center rounded-xl border-none bg-muted/50 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/80"
							>
								Create a post...
							</div>
						</button>
						<button
							aria-label="Create a post with an image"
							class="grid size-8 h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground lg:h-10 lg:w-10"
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								composerOpen = true;
							}}
						>
							<svg
								aria-hidden="true"
								class="lucide-icon lucide lucide-image h-4 w-4 lg:h-5 lg:w-5"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"
								><rect height="18" rx="2" ry="2" width="18" x="3" y="3" /><circle
									cx="9"
									cy="9"
									r="2"
								/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg
							>
						</button>
						<button
							aria-label="Create a post with a link"
							class="grid size-8 h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground lg:h-10 lg:w-10"
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								composerOpen = true;
							}}
						>
							<svg
								aria-hidden="true"
								class="lucide-icon lucide lucide-link h-4 w-4 lg:h-5 lg:w-5"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"
								><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path
									d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
								/></svg
							>
						</button>
						<button
							aria-label="Search posts"
							class="grid size-8 h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground lg:h-10 lg:w-10"
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								searchOpen = true;
							}}
						>
							<svg
								aria-hidden="true"
								class="lucide-icon lucide lucide-search h-4 w-4 lg:h-5 lg:w-5"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"
								><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg
							>
						</button>
					</div>
				{/if}
				{#if composerOpen}
					<div
						class="mt-3 relative z-20 overflow-hidden rounded-xl border border-primary/20 bg-card shadow-lg shadow-primary/5"
					>
						<div class="space-y-6 p-6">
							<div class="flex items-center gap-3">
								<a
									class="transition-transform hover:scale-110"
									href={session.user ? `/@${session.user.username}` : '/community'}
								>
									<div
										class="relative flex size-8 h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm text-muted-foreground ring-2 ring-background"
									>
										<img
											alt={session.user?.username ?? 'You'}
											class="h-full w-full object-cover"
											src={session.user?.pfp || '/rover.jpg'}
										/>
									</div>
								</a>
								<span class="text-sm font-bold text-muted-foreground">Posting in</span>
								<div class="relative">
									<button
										type="button"
										class="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full border border-dashed border-border bg-muted/30 px-3 text-[0.8rem] font-medium transition hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
										aria-haspopup="menu"
										aria-expanded={pickerOpen}
										onclick={() => (pickerOpen = !pickerOpen)}
									>
										<span class="font-bold">{postingIn}</span>
										<svg
											aria-hidden="true"
											class="size-3.5"
											fill="none"
											stroke="currentColor"
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg
										>
									</button>
									{#if pickerOpen}
										<div
											role="menu"
											{@attach menuGlass({ radius: 8 })}
											class="lg-frost absolute left-0 top-full z-50 mt-1 min-w-32 overflow-hidden rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
										>
											{#each categoryNames as name, __key (name + ':' + __key)}
												<button
													type="button"
													role="menuitemradio"
													aria-checked={postingIn === name}
													class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted"
													onclick={() => {
														postingIn = name;
														pickerOpen = false;
													}}
												>
													<span class="w-4 shrink-0">{postingIn === name ? '✓' : ''}</span>
													{name}
												</button>
											{/each}
										</div>
									{/if}
								</div>
							</div>

							<div class="space-y-3">
								<input
									class="h-auto w-full border-none bg-transparent px-0 py-2 text-3xl font-black tracking-tight text-foreground shadow-none outline-none placeholder:text-muted-foreground/30 focus-visible:ring-0"
									placeholder="Give your post a title..."
									maxlength={TITLE_LIMIT}
									autofocus
									bind:value={title}
								/>
								{#if previewMode}
									<div class="prose prose-invert min-h-[160px] w-full text-lg leading-relaxed">
										{#if content.trim()}
											{@html renderMarkdown(content)}
										{:else}
											<p class="text-muted-foreground">Nothing to preview yet.</p>
										{/if}
									</div>
								{:else}
									<textarea
										bind:this={bodyEl}
										class="min-h-[160px] w-full resize-none border-none bg-transparent p-0 text-lg leading-relaxed text-muted-foreground/90 shadow-none outline-none placeholder:text-muted-foreground focus-visible:ring-0"
										placeholder="Share your thoughts, theories, or questions..."
										bind:value={content}
									></textarea>
								{/if}
							</div>
						</div>

						<div
							class="flex items-center justify-between gap-2 border-t border-border/40 bg-muted/30 px-3 py-2"
						>
							<div
								class="no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto"
								use:dragScroll
							>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Bold"
									title="Bold"
									onclick={() => wrap('**', '**')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"
										/></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Italic"
									title="Italic"
									onclick={() => wrap('_', '_')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path d="M19 4h-9" /><path d="M14 20H5" /><path d="M15 4 9 20" /></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Inline Spoiler"
									title="Inline spoiler"
									onclick={() => wrap('||', '||')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"
										/><path
											d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"
										/><path d="m2 2 20 20" /></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Insert Image"
									title="Insert an image"
									onclick={() => insert('![](https://)')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><rect height="18" rx="2" ry="2" width="18" x="3" y="3" /><circle
											cx="9"
											cy="9"
											r="2"
										/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Reference a Post"
									title="Reference a post"
									onclick={() => insert('[post](/community/)')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"
										/><path
											d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"
										/></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Add a Poll"
									title="Add a poll"
									onclick={() => insert('\n\n- [ ] option one\n- [ ] option two\n')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path d="M3 3v18h18" /><rect height="8" width="4" x="7" y="10" /><rect
											height="12"
											width="4"
											x="15"
											y="6"
										/></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
									aria-label="Tag Anime"
									title="Tag an anime"
									onclick={() => insert('#{anime}')}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"
										/><circle cx="7.5" cy="7.5" fill="currentColor" r="1" /></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 transition-colors hover:bg-background/80 hover:text-foreground"
									class:text-primary={wholeSpoiler}
									class:text-muted-foreground={!wholeSpoiler}
									aria-label="Whole Post Spoiler"
									aria-pressed={wholeSpoiler}
									title="Mark the whole post as a spoiler"
									onclick={() => (wholeSpoiler = !wholeSpoiler)}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
										/><path d="m9 12 2 2 4-4" /></svg
									>
								</button>
								<button
									type="button"
									class="rounded p-1.5 transition-colors hover:bg-background/80 hover:text-foreground"
									class:text-primary={previewMode}
									class:text-muted-foreground={!previewMode}
									aria-label="Toggle Preview"
									aria-pressed={previewMode}
									title="Preview"
									onclick={() => (previewMode = !previewMode)}
								>
									<svg
										aria-hidden="true"
										class="size-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
										/><circle cx="12" cy="12" r="3" /></svg
									>
								</button>
							</div>
							<div class="flex shrink-0 items-center gap-2">
								<button
									class="inline-flex h-9 items-center justify-center gap-1 rounded-full px-4 text-[0.8rem] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground lg:px-5"
									type="button"
									onclick={() => {
										composerOpen = false;
										pickerOpen = false;
									}}>Cancel</button
								>
								<button
									class="inline-flex h-9 items-center justify-center gap-1 rounded-full bg-primary px-4 text-[0.8rem] font-bold text-primary-foreground transition hover:bg-primary/80 disabled:pointer-events-none disabled:opacity-50 lg:px-5"
									type="button"
									aria-label="Publish post"
									disabled={!title.trim() || !content.trim()}
									onclick={submit}>Post</button
								>
							</div>
						</div>
					</div>
				{/if}
			</div>

			<div
				class="mt-3 flex items-start gap-2 border-l-2 border-destructive/40 py-0.5 pl-2 text-xs text-foreground/80 sm:items-center sm:gap-2.5 sm:pl-3 md:text-sm"
			>
				<svg
					aria-hidden="true"
					class="lucide-icon lucide lucide-circle-question-mark mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive/80 sm:mt-0 md:h-4 md:w-4"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					viewBox="0 0 24 24"
					><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path
						d="M12 17h.01"
					/></svg
				>
				<span class="leading-relaxed">
					Need a support or encounter a problem?
					<a class="font-semibold text-destructive hover:underline" href="/support"
						>create a ticket</a
					>
					we will help you.
					<a class="font-semibold text-muted-foreground hover:underline" href="/support"
						>read more...</a
					>
				</span>
			</div>
			<div
				class="mt-2 flex items-start gap-2 border-l-2 border-primary/40 py-0.5 pl-2 text-xs text-foreground/80 sm:items-center sm:gap-2.5 sm:pl-3 md:text-sm"
			>
				<svg
					aria-hidden="true"
					class="lucide-icon lucide lucide-book-open mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/80 sm:mt-0 md:h-4 md:w-4"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					viewBox="0 0 24 24"
					><path d="M12 7v14" /><path
						d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"
					/></svg
				>
				<span class="leading-relaxed">
					New here? Please skim the
					<a class="font-semibold text-primary transition-colors hover:underline" href="/guidelines"
						>community guidelines</a
					>
					before posting.
				</span>
			</div>

			<div class="flex flex-col gap-4">
				<div
					class="no-scrollbar flex cursor-grab items-center gap-2 overflow-x-auto pb-2 select-none active:cursor-grabbing lg:pb-0"
					use:dragScroll
				>
					{#each categories as option}
						<button
							class="inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-md px-2.5 text-xs font-bold whitespace-nowrap transition {category ===
							option.name
								? 'bg-primary text-primary-foreground'
								: 'border border-border bg-background hover:bg-muted hover:text-foreground'}"
							type="button"
							onclick={() => (category = option.name)}
						>
							{option.name}
							{#if option.count}<span class="text-[10px] opacity-70">{option.count}</span>{/if}
						</button>
					{/each}
				</div>

				<div
					class="no-scrollbar flex cursor-grab items-center gap-4 overflow-x-auto pb-2 select-none active:cursor-grabbing lg:pb-0"
					use:dragScroll
				>
					<div
						class="inline-flex h-8 w-fit items-center justify-center gap-2 rounded-lg bg-transparent p-[3px] text-muted-foreground"
						role="tablist"
						aria-orientation="horizontal"
					>
						{#each sorts as option}
							<button
								aria-selected={sort === option}
								class="relative flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-2 rounded-md border border-transparent px-4 py-2 text-sm font-bold whitespace-nowrap text-muted-foreground transition hover:text-foreground data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
								data-state={sort === option ? 'active' : 'inactive'}
								role="tab"
								type="button"
								aria-busy={sorting && sort === option}
								data-loading={sorting && sort === option ? 'true' : undefined}
								onpointerdown={(event) => event.stopPropagation()}
								onclick={() => void selectSort(option)}
							>
								{#if option === 'hot'}
									<svg
										aria-hidden="true"
										class="h-4 w-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
										/></svg
									>
								{:else if option === 'new'}
									<svg
										aria-hidden="true"
										class="h-4 w-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg
									>
								{:else if option === 'top'}
									<svg
										aria-hidden="true"
										class="h-4 w-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978" /><path
											d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"
										/><path d="M18 9h1.5a1 1 0 0 0 0-5H18" /><path d="M4 22h16" /><path
											d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"
										/><path d="M6 9H4.5a1 1 0 0 1 0-5H6" /></svg
									>
								{:else}
									<svg
										aria-hidden="true"
										class="h-4 w-4 rotate-180"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg
									>
								{/if}
								{option.charAt(0).toUpperCase() + option.slice(1)}
							</button>
						{/each}
					</div>
				</div>
			</div>

			<div class="relative flex flex-col">
				<h2 class="sr-only">Posts</h2>
				{#each filtered as item, __key (item.id + ':' + __key)}
					<div
						class="group relative flex flex-col border-b border-border bg-transparent py-4 transition duration-200 hover:bg-muted/5 lg:px-2 lg:py-5"
					>
						<div class="mb-2 flex items-center justify-between">
							<div class="flex items-center gap-2">
								<a
									class="relative block h-6 w-6 shrink-0 transition-transform hover:scale-110 lg:h-8 lg:w-8"
									href="/@{item.author}"
								>
									{#if item.author_avatar}
										<Avatar
											src={item.author_avatar}
											alt={item.author}
											frame={item.author_frame}
											size={28}
										/>
									{:else}
										<span
											class="grid h-full w-full place-items-center rounded-full border border-border/50 bg-muted text-[10px] font-bold text-muted-foreground"
										>
											{item.author.slice(0, 2).toUpperCase()}
										</span>
									{/if}
									{#if item.author_frame}
										<img
											alt=""
											class="avatar-frame-overlay"
											draggable="false"
											loading="eager"
											src={decorUrl(item.author_frame)}
											style="z-index: 0;"
										/>
									{/if}
								</a>
								<div class="flex flex-col justify-center">
									<div class="flex items-center gap-2">
										<span class="text-xs font-black tracking-tight text-foreground lg:text-sm">
											<RankedName
												name={item.author_display_name}
												level={item.author_level ?? 1}
												color={item.author_rn_color || rankColor(item.author_level)}
												cls={item.author_rn_class}
												delay={item.author_rn_delay}
											/>
										</span>
										{@render rankTag(item)}
									</div>
									<div
										class="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground/75"
									>
										<a class="transition-colors hover:text-primary" href="/@{item.author}"
											>u/{item.author}</a
										>
										<span class="opacity-30">•</span>
										<span>{item.time}</span>
									</div>
								</div>
							</div>
						</div>
						<a
							class="group/title w-full text-left focus:outline-none"
							href="/community/{item.slug}"
						>
							<h3
								class="mb-1 text-base leading-tight font-bold transition-colors group-hover/title:text-primary lg:mb-2 lg:text-xl"
							>
								{item.title}
							</h3>
						</a>
						<div class="mb-3">
							<span
								class="inline-flex h-5 items-center gap-1 rounded-4xl border border-border bg-muted/30 px-2 text-[10px] font-bold text-muted-foreground uppercase"
							>
								{item.category}
							</span>
						</div>
						<div class="mb-4 overflow-hidden break-words">
							{#if excerptHtml(item)}
								<div
									class="community-content feed-excerpt prose prose-sm dark:prose-invert mb-3 line-clamp-3 !max-w-none text-[0.95rem] leading-relaxed text-muted-foreground"
								>
									{@html excerptHtml(item)}
								</div>
							{/if}
							{#if mediaUrls(item).length > 1}
								<div
									class="group/gallery relative mt-4 w-full overflow-hidden rounded-xl border border-border/50 bg-background"
								>
									<div class="relative h-full w-full">
										<div class="overflow-hidden">
											<div
												class="flex h-full"
												style={`transform: translate3d(-${(gallery[item.id] ?? 0) * 100}%, 0px, 0px); transition: transform .35s cubic-bezier(.4,0,.2,1);`}
											>
												{#each mediaUrls(item) as href, index (href)}
													<div
														class="relative flex min-w-0 shrink-0 grow-0 basis-full items-center justify-center overflow-hidden"
													>
														<div
															class="bg-muted/20 relative flex h-[320px] w-full items-center justify-center overflow-hidden"
														>
															<div class="absolute inset-0 opacity-30">
																<img
																	src={href}
																	alt=""
																	loading="eager"
																	class="h-full w-full scale-125 object-cover blur-2xl"
																/>
															</div>
															<img
																src={href}
																alt={item.title}
																loading="eager"
																class="relative z-10 h-full max-h-[320px] w-auto object-contain shadow-sm"
															/>
														</div>
													</div>
												{/each}
											</div>
										</div>
										{#if mediaUrls(item).length > 1}
											<div
												class="absolute right-3 bottom-3 z-20 rounded-full bg-black/60 px-2 py-1 text-[11px] font-bold text-white shadow-sm backdrop-blur-md"
											>
												{(gallery[item.id] ?? 0) + 1}/{mediaUrls(item).length}
											</div>
											<button
												type="button"
												aria-label="Previous image"
												onclick={() => shiftGallery(item.id, -1, mediaUrls(item).length)}
												class="absolute top-1/2 left-3 z-20 size-7 -translate-y-1/2 rounded-full border border-white/10 bg-black/50 text-white opacity-0 transition group-hover/gallery:opacity-100"
											>
												‹
											</button>
											<button
												type="button"
												aria-label="Next image"
												onclick={() => shiftGallery(item.id, 1, mediaUrls(item).length)}
												class="absolute top-1/2 right-3 z-20 size-7 -translate-y-1/2 rounded-full border border-white/10 bg-black/50 text-white opacity-0 transition group-hover/gallery:opacity-100"
											>
												›
											</button>
										{/if}
									</div>
								</div>
							{:else if mediaUrls(item).length === 1}
								{#each mediaUrls(item) as href, __key (href + ':' + __key)}
									<div
										class="group relative mt-4 w-full overflow-hidden rounded-xl border border-border/50"
									>
										<div
											class="bg-muted/20 relative flex w-full items-center justify-center overflow-hidden"
										>
											<div class="absolute inset-0 opacity-30">
												<img
													src={href}
													alt=""
													loading="eager"
													class="h-full w-full scale-125 object-cover blur-2xl"
												/>
											</div>
											<img
												src={href}
												alt={item.title}
												loading="eager"
												class="relative z-10 my-2 max-h-[320px] w-auto max-w-full object-contain shadow-sm"
											/>
										</div>
									</div>
								{/each}
							{/if}
						</div>
						<div class="mt-2 flex items-center gap-2 lg:gap-3">
							<div
								class="flex h-8 items-center overflow-hidden rounded-full bg-muted/40 transition-colors hover:bg-muted/60 lg:h-9"
							>
								<button
									aria-label="Upvote"
									aria-pressed={item.user_vote === 1}
									class="group/vote flex h-full items-center justify-center px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-orange-500 lg:px-3"
									type="button"
									onclick={() => vote(item, 1)}
								>
									<svg
										aria-hidden="true"
										class="lucide-icon lucide lucide-arrow-big-up h-5 w-5 lg:h-6 lg:w-6"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M9 13a1 1 0 0 0-1-1H5.061a1 1 0 0 1-.75-1.811l6.836-6.835a1.207 1.207 0 0 1 1.707 0l6.835 6.835a1 1 0 0 1-.75 1.811H16a1 1 0 0 0-1 1v6a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z"
										/></svg
									>
								</button>
								<span class="min-w-[2ch] text-center text-xs font-black text-foreground lg:text-sm"
									>{item.votes}</span
								>
								<button
									aria-label="Downvote"
									aria-pressed={item.user_vote === -1}
									class="group/vote flex h-full items-center justify-center px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-blue-500 lg:px-3"
									type="button"
									onclick={() => vote(item, -1)}
								>
									<svg
										aria-hidden="true"
										class="lucide-icon lucide lucide-arrow-big-down h-5 w-5 lg:h-6 lg:w-6"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path
											d="M15 11a1 1 0 0 0 1 1h2.939a1 1 0 0 1 .75 1.811l-6.835 6.836a1.207 1.207 0 0 1-1.707 0L4.31 13.81a1 1 0 0 1 .75-1.811H8a1 1 0 0 0 1-1V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1z"
										/></svg
									>
								</button>
							</div>
							<a
								class="inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs font-bold text-muted-foreground transition hover:bg-muted hover:text-foreground lg:h-9"
								href="/community/{item.slug}"
							>
								<svg
									aria-hidden="true"
									class="lucide-icon lucide lucide-message-square h-4 w-4"
									fill="none"
									stroke="currentColor"
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									viewBox="0 0 24 24"
									><path
										d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"
									/></svg
								>
								<span class="text-xs font-bold">{item.comments}</span>
							</a>
							{#if session.user && (item.author_id === session.user.id || item.authorId === session.user.id)}
								<button
									type="button"
									aria-label="Delete post"
									title="Delete post"
									class="inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs font-bold text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive lg:h-9"
									onclick={() => deleteOwnPost(item)}
								>
									<svg
										aria-hidden="true"
										class="lucide-icon lucide lucide-trash-2 h-4 w-4"
										fill="none"
										stroke="currentColor"
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										viewBox="0 0 24 24"
										><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path
											d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
										/><path d="M10 11v6" /><path d="M14 11v6" /></svg
									>
								</button>
							{/if}
						</div>
					</div>
				{:else}
					<div class="flex flex-col items-center gap-2 py-20 text-center md:py-16">
						<p class="text-sm font-medium text-zinc-300">No posts yet.</p>
						<p class="text-xs text-zinc-500">Be the first to start a discussion.</p>
					</div>
				{/each}
				{#if filtered.length}
					<div class="flex justify-center py-12" use:infinite>
						<div class="flex flex-col items-center gap-3">
							<svg
								aria-hidden="true"
								class="lucide-icon lucide lucide-loader-circle h-6 w-6 text-primary"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg
							>
							<span class="text-[10px] font-black tracking-[0.2em] text-muted-foreground uppercase"
								>{exhausted ? 'No More Posts' : 'Loading More...'}</span
							>
						</div>
					</div>
				{/if}
			</div>
		</div>

		<div class="hidden space-y-6 lg:col-span-4 lg:block lg:self-stretch">
			<div class="space-y-6 lg:h-full">
				<div
					class="group relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-lg shadow-primary/5 lg:p-8"
				>
					<div
						class="absolute -top-6 -right-6 rotate-12 p-4 opacity-5 transition-opacity duration-500 group-hover:opacity-10"
					>
						<svg
							aria-hidden="true"
							class="lucide-icon lucide lucide-users h-32 w-32"
							fill="none"
							stroke="currentColor"
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							viewBox="0 0 24 24"
							><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path
								d="M16 3.128a4 4 0 0 1 0 7.744"
							/><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="4" /></svg
						>
					</div>
					<div class="relative z-10">
						<div class="mb-2 flex items-center gap-2">
							<span
								class="inline-flex h-5 items-center gap-1 rounded-4xl border border-primary/30 bg-primary/10 px-2 text-[10px] font-bold tracking-wider text-primary uppercase"
							>
								<span class="mr-1">●</span> Online</span
							>
						</div>
						<h2 class="mb-2 text-2xl font-black tracking-tight uppercase italic">
							Anime<span class="text-primary">Hub</span>
						</h2>
						<p class="mb-6 text-sm font-medium text-muted-foreground">
							The best place to discuss your favorite series, share art, and connect with fans.
						</p>
						<!-- Counts are live membership, so the visual frames mask them. -->
						<div class="mb-6 grid grid-cols-2 gap-4" data-visual-volatile="">
							<div>
								<span class="block text-2xl font-black text-foreground"
									>{formatCount(data.stats?.online ?? 0)}</span
								>
								<span class="text-[10px] font-bold tracking-widest text-muted-foreground uppercase"
									>Online Now</span
								>
							</div>
							<div>
								<span class="block text-2xl font-black text-foreground"
									>{formatCount(data.stats?.members ?? 0)}</span
								>
								<span class="text-[10px] font-bold tracking-widest text-muted-foreground uppercase"
									>Members</span
								>
							</div>
						</div>
					</div>
				</div>

				<div
					class="overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow duration-300 hover:shadow-md"
				>
					<div class="border-b border-border/40 bg-muted/20 p-5 backdrop-blur-sm">
						<span
							class="flex items-center gap-2 text-xs font-black tracking-widest text-muted-foreground uppercase"
						>
							<svg
								aria-hidden="true"
								class="lucide-icon lucide lucide-hash h-3 w-3 text-primary"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"
								><line x1="4" x2="20" y1="9" y2="9" /><line x1="4" x2="20" y1="15" y2="15" /><line
									x1="10"
									x2="8"
									y1="3"
									y2="21"
								/><line x1="16" x2="14" y1="3" y2="21" /></svg
							>
							Topics
						</span>
					</div>
					<div class="space-y-1 p-2">
						{#each topics as topic}
							{@const active =
								(topic.name === 'All Posts' && category === 'All') || topic.name === category}
							<button
								class="group flex w-full items-center justify-between rounded-lg border p-3 transition duration-200 {active
									? 'border-primary/20 bg-primary/10 text-primary'
									: 'border-transparent text-muted-foreground hover:border-border hover:bg-muted/30 hover:text-foreground'}"
								type="button"
								onclick={() => (category = topic.name === 'All Posts' ? 'All' : topic.name)}
							>
								<div class="flex items-center gap-3">
									<div
										class="flex h-8 w-8 items-center justify-center rounded-lg font-bold transition-colors {active
											? 'bg-primary text-primary-foreground'
											: 'bg-muted group-hover:bg-background'}"
									>
										{#if topic.icon === 'sparkles'}
											<svg
												aria-hidden="true"
												class="h-4 w-4"
												fill="none"
												stroke="currentColor"
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												viewBox="0 0 24 24"
												><path
													d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"
												/><path d="M20 2v4" /><path d="M22 4h-4" /><circle
													cx="4"
													cy="20"
													r="2"
												/></svg
											>
										{:else}
											<svg
												aria-hidden="true"
												class="h-4 w-4"
												fill="none"
												stroke="currentColor"
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												viewBox="0 0 24 24"
												><line x1="4" x2="20" y1="9" y2="9" /><line
													x1="4"
													x2="20"
													y1="15"
													y2="15"
												/><line x1="10" x2="8" y1="3" y2="21" /><line
													x1="16"
													x2="14"
													y1="3"
													y2="21"
												/></svg
											>
										{/if}
									</div>
									<span class="text-sm font-bold">{topic.name}</span>
								</div>
								{#if topic.count}
									<span class="text-[10px] font-bold opacity-70">{topic.count}</span>
								{/if}
							</button>
						{/each}
					</div>
				</div>

				{#if topWeek.length}
					<div
						class="overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow duration-300 hover:shadow-md lg:sticky lg:top-24"
					>
						<div
							class="flex h-14 items-center justify-between border-b border-border/40 bg-gradient-to-r from-amber-500/10 via-transparent to-transparent px-5"
						>
							<span
								class="flex items-center gap-2 text-xs font-black tracking-widest text-amber-600 uppercase dark:text-amber-400"
							>
								<svg
									aria-hidden="true"
									class="lucide-icon lucide lucide-trophy h-4 w-4"
									fill="none"
									stroke="currentColor"
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									viewBox="0 0 24 24"
									><path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978" /><path
										d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"
									/><path d="M18 9h1.5a1 1 0 0 0 0-5H18" /><path d="M4 22h16" /><path
										d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"
									/><path d="M6 9H4.5a1 1 0 0 1 0-5H6" /></svg
								>
								Top This Week
							</span>
							<a
								class="text-[10px] font-black tracking-widest text-muted-foreground uppercase hover:text-foreground"
								href="/leaderboard">Hall of Fame</a
							>
						</div>
						<div class="p-2">
							{#each topWeek as person, __key (person.rank + ':' + __key)}
								<a
									class="group relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-lg p-3 transition-colors hover:bg-muted/50"
									href="/@{person.username}"
								>
									<span
										class="z-10 w-5 shrink-0 text-center text-xl font-black italic select-none {person.rank ===
										1
											? 'text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]'
											: person.rank === 2
												? 'text-zinc-300'
												: person.rank === 3
													? 'text-orange-400'
													: 'text-muted-foreground'}">{person.rank}</span
									>
									<div class="relative z-10 transition-transform group-hover:scale-110">
										<img
											alt={person.username}
											class="h-10 w-10 rounded-full border-2 object-cover {person.rank === 1
												? 'border-amber-400'
												: person.rank === 2
													? 'border-zinc-300'
													: person.rank === 3
														? 'border-orange-400'
														: 'border-border'}"
											src={person.avatar || '/rover.jpg'}
											loading="eager"
										/>
										{#if person.frame}
											<img
												alt=""
												class="avatar-frame-overlay"
												draggable="false"
												loading="eager"
												src={decorUrl(person.frame)}
												style="z-index: 0;"
											/>
										{/if}
										{#if person.rank === 1}
											<div class="absolute -top-2 -right-1 rotate-12 drop-shadow-sm">
												<svg
													aria-hidden="true"
													class="h-4 w-4 fill-amber-400 text-amber-400"
													fill="none"
													stroke="currentColor"
													stroke-linecap="round"
													stroke-linejoin="round"
													stroke-width="2"
													viewBox="0 0 24 24"
													><path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978" /><path
														d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"
													/><path d="M18 9h1.5a1 1 0 0 0 0-5H18" /><path d="M4 22h16" /><path
														d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"
													/><path d="M6 9H4.5a1 1 0 0 1 0-5H6" /></svg
												>
											</div>
										{/if}
									</div>
									<div class="z-10 flex min-w-0 flex-1 flex-col">
										<span class="truncate text-sm font-black tracking-tight">
											<RankedName
												name={person.display}
												level={person.level ?? 1}
												color={person.color}
												cls={person.rn_class}
												delay={person.delay}
											/>
										</span>
										<span class="text-[10px] leading-none font-bold text-muted-foreground/75"
											>u/{person.username}</span
										>
										<div class="mt-0.5 flex items-center gap-1.5">
											<svg
												aria-hidden="true"
												class="xp-mark h-3 w-3 shrink-0 text-primary"
												fill="none"
												viewBox="0 0 12 12"
											>
												<path
													d="M1.4 5.9 L6 1.6 L10.6 5.9 L8.7 5.9 L6 3.4 L3.3 5.9 Z"
													fill="currentColor"
												/>
												<path
													d="M1.4 10.2 L6 5.9 L10.6 10.2 L8.7 10.2 L6 7.7 L3.3 10.2 Z"
													fill="currentColor"
													opacity="0.45"
												/>
											</svg>
											<span class="text-[10px] font-black tracking-widest text-foreground uppercase"
												>{person.xp}</span
											>
											<span
												class="text-[10px] font-bold tracking-widest text-muted-foreground/75 uppercase"
												>XP</span
											>
										</div>
									</div>
									<div
										class="absolute inset-0 bg-gradient-to-r from-amber-500/5 to-transparent opacity-0 transition-opacity group-hover:opacity-100"
									></div>
								</a>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		</div>
	</div>
</div>

<div class="fixed top-1/2 right-0 z-50 flex -translate-y-1/2 flex-col items-end gap-0.5">
	<button
		class="group relative flex h-12 w-8 lg:hover:w-36 items-center overflow-hidden rounded-l-lg border-y border-l border-white/[0.08] bg-[#0a0a0a]/90 text-gray-400 shadow-lg backdrop-blur-3xl transition-[width,background-color,color] duration-300 hover:bg-[#0a0a0a]/98 hover:text-white lg:hover:w-36"
		type="button"
		title="Mark all as read"
		hidden={composerOpen}
		onclick={async () => {
			await fetch('/api/v1/notifications/mark-all-read', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ type: 'community' })
			}).catch(() => null);
		}}
	>
		<div class="flex min-w-max items-center justify-center gap-2 px-2">
			<svg
				aria-hidden="true"
				class="size-4 shrink-0"
				fill="none"
				stroke="currentColor"
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="2"
				viewBox="0 0 24 24"><path d="M18 6 7 17l-5-5" /><path d="m22 10-7.5 7.5L13 16" /></svg
			>
			<span
				class="text-[10px] font-bold whitespace-nowrap opacity-0 transition-opacity duration-300 lg:group-hover:opacity-100"
				>Mark all read</span
			>
		</div>
	</button>
</div>
