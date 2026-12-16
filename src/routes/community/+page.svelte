<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const first = page.data as any;
	let more = $state<any[]>([]);
	let pageNo = $state(1);
	let loadingMore = $state(false);
	let exhausted = $state(false);

	const data = $derived(first);
	const posts = $derived([...(data.posts ?? []), ...more] as any[]);
	const pinned = $derived(posts.filter((p) => p.pinned).slice(0, 3));
	const feed = $derived(posts.filter((p) => !p.pinned));

	let sort = $state(data.sort ?? 'hot');
	let category = $state('All');
	let title = $state('');
	let content = $state('');
	let composerOpen = $state(false);

	const categories = ['All', 'General', 'News', 'Recommendations', 'Art & Media', 'Discussion', 'Help & Support', 'Feedback'];
	const sorts = [
		{ id: 'hot', label: 'Hot' },
		{ id: 'new', label: 'New' },
		{ id: 'top', label: 'Top' },
		{ id: 'old', label: 'Old' }
	];

	const topics = [
		{ name: 'General', count: '10.0k' },
		{ name: 'News', count: '192' },
		{ name: 'Recommendations', count: '822' },
		{ name: 'Art & Media', count: '684' },
		{ name: 'Discussion', count: '1.3k' },
		{ name: 'Help & Support', count: '392' },
		{ name: 'Feedback', count: '412' }
	];

	const topWeek = [
		{ name: 'SumitWagh', xp: '288.1k', rank: 1, tone: 'text-amber-400' },
		{ name: 'QUAD45', xp: '277.9k', rank: 2, tone: 'text-zinc-300' },
		{ name: 'ADORABLE HEALER', xp: '248.5k', rank: 3, tone: 'text-orange-400' },
		{ name: 'mad', xp: '221.3k', rank: 4, tone: 'text-zinc-500' },
		{ name: 'LeaderOfNados', xp: '210.1k', rank: 5, tone: 'text-zinc-500' }
	];

	const filtered = $derived(category === 'All' ? feed : feed.filter((p) => p.category === category));

	async function loadMore() {
		if (loadingMore || exhausted) return;
		loadingMore = true;
		try {
			const res = await fetch(`/api/v1/community/posts?sort=${sort}&page=${pageNo + 1}`);
			const json = await res.json();
			more = [...more, ...(json.posts ?? [])];
			pageNo += 1;
			if (!json.posts?.length || pageNo >= (json.totalPages ?? pageNo)) exhausted = true;
		} finally {
			loadingMore = false;
		}
	}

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
	<title>Community - Re:ANIME</title>
</svelte:head>

<div class="container mx-auto max-w-[1400px] px-4 pt-20 pb-16">
	<header class="mb-8 flex flex-col items-center text-center lg:mb-10">
		<div class="c-1m9rjzv mb-4 rounded-2xl border border-border/50 bg-primary/10 p-3 shadow-sm transition duration-300 lg:p-4">
			<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-8 w-8 text-primary transition-colors duration-300 lg:h-10 lg:w-10" aria-hidden="true">
				<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
				<path d="M16 3.128a4 4 0 0 1 0 7.744" />
				<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
				<circle cx="9" cy="7" r="4" />
			</svg>
		</div>
		<h1 class="mb-2 px-1 text-2xl font-black tracking-tight text-foreground uppercase italic transition duration-300 lg:mb-4 lg:text-5xl">
			Community <span class="text-primary">Hub</span>
		</h1>
		<p class="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground lg:text-lg">
			Join the discussion, share your art, and connect with fellow anime enthusiasts.
		</p>
	</header>

	<div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
		<div class="min-w-0">
			{#if pinned.length}
				<div class="mb-4">
					<div class="mb-3 flex items-center justify-center gap-2 px-1 lg:mb-4 lg:justify-start">
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4 lg:h-5 lg:w-5" aria-hidden="true">
							<path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
						</svg>
						<h2 class="text-xs font-black tracking-wider text-muted-foreground uppercase lg:text-sm">Pinned Posts</h2>
					</div>
					<div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
						{#each pinned as item (item.id)}
							<a
								href="/community/{item.slug}"
								class="group relative h-40 cursor-pointer overflow-hidden rounded-xl border border-border/40 shadow-sm transition duration-300 hover:border-primary/40 hover:shadow-md lg:h-48"
							>
								<div class="absolute inset-0 bg-muted/50">
									<div class="h-full w-full bg-gradient-to-br from-zinc-800 to-zinc-900"></div>
									<div class="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent"></div>
									<div class="pointer-events-none absolute inset-0 bg-[radial-gradient(#00000060_1.5px,transparent_1.5px)] [background-size:12px_12px] opacity-40"></div>
								</div>
								<div class="absolute inset-0 flex flex-col justify-end p-5 text-left">
									<div class="mb-2 flex items-center gap-2">
										<span class="rounded bg-primary px-1.5 py-0.5 text-[9px] font-black tracking-widest text-black uppercase">{item.category}</span>
										<span class="text-[9px] font-black tracking-widest text-zinc-400 uppercase">{item.flair}</span>
									</div>
									<h3 class="text-sm leading-tight font-black text-white lg:text-base">{item.title}</h3>
									<p class="mt-1 text-[10px] font-bold text-muted-foreground/75">u/{item.author}</p>
								</div>
							</a>
						{/each}
					</div>
				</div>
			{/if}

			<div class="mb-4 rounded-xl border border-border/40 bg-card p-3">
				<div class="flex items-center gap-3">
					<div class="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-black text-primary">
						{session.user ? session.user.username.slice(0, 2).toUpperCase() : 'RE'}
					</div>
					<input
						class="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-primary/60"
						placeholder="Create a post..."
						bind:value={title}
						onfocus={() => (composerOpen = true)}
						aria-label="Post title"
					/>
					<div class="hidden items-center gap-2 text-zinc-500 sm:flex">
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /></svg>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><circle cx="12" cy="12" r="10" /><circle cx="8.5" cy="9.5" r=".5" /><circle cx="15.5" cy="9.5" r=".5" /><path d="M8 14a4 4 0 0 0 8 0" /></svg>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
					</div>
					<button
						class="h-9 shrink-0 rounded-lg bg-primary px-4 text-xs font-black text-black transition hover:brightness-110 disabled:opacity-40"
						disabled={!title.trim() || !content.trim()}
						onclick={submit}>Post</button
					>
				</div>
				{#if composerOpen}
					<textarea
						class="mt-3 w-full resize-y rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-primary/60"
						rows="3"
						placeholder="Write something..."
						bind:value={content}
					></textarea>
				{/if}
			</div>

			<div class="mb-4 flex items-start gap-2 rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
				<span>
					Need a support or encounter a problem? <a href="/support" class="font-semibold text-primary underline">create a ticket</a> we will help you.
					<a href="/guidelines" class="ml-1 font-semibold text-primary hover:underline">community guidelines</a>
				</span>
			</div>

			<div class="mb-3 flex flex-wrap items-center gap-1.5">
				{#each categories as name}
					<button
						class="rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors {category === name
							? 'border-primary bg-primary text-black'
							: 'border-border/60 bg-muted/30 text-muted-foreground hover:text-white'} sm:text-xs"
						onclick={() => (category = name)}>{name}</button
					>
				{/each}
			</div>

			<div class="mb-4 flex items-center gap-1 border-b border-border/40 pb-2 text-xs font-semibold">
				{#each sorts as option}
					<a
						href="/community?sort={option.id}"
						class="rounded px-2.5 py-1 transition-colors {sort === option.id ? 'text-primary' : 'text-muted-foreground hover:text-white'}">
						{option.label}
					</a>
				{/each}
				<div class="ml-auto hidden items-center gap-2 text-muted-foreground sm:flex">
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
					<input class="h-8 w-44 rounded-lg border border-white/10 bg-black/40 px-2 text-[11px] text-white outline-none focus:border-primary/60" placeholder="Search posts, authors..." aria-label="Search community posts" />
				</div>
			</div>

			<ul class="space-y-2">
				{#each filtered as item (item.id)}
					<li class="relative rounded-xl border border-border/40 bg-card p-4 transition-colors hover:border-border">
						<div class="flex gap-3">
							<div class="flex w-9 shrink-0 flex-col items-center gap-0.5">
								<button
									class="grid size-6 place-items-center rounded transition-colors {item.user_vote === 1 ? 'text-primary' : 'text-zinc-500 hover:text-white'}"
									aria-label="Upvote"
									onclick={() => vote(item, 1)}
								>
									<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" class="size-3.5"><path d="m12 5 7 7h-4v7h-6v-7H5z" /></svg>
								</button>
								<span class="text-[11px] font-black tabular-nums text-white">{item.votes}</span>
								<button
									class="grid size-6 place-items-center rounded transition-colors {item.user_vote === -1 ? 'text-red-400' : 'text-zinc-500 hover:text-white'}"
									aria-label="Downvote"
									onclick={() => vote(item, -1)}
								>
									<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" class="size-3.5"><path d="m12 19-7-7h4V5h6v7h4z" /></svg>
								</button>
							</div>

							<div class="min-w-0 flex-1">
								<div class="mb-1 flex items-center gap-2">
									<div class="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-zinc-700 to-zinc-900 text-[10px] font-black text-white ring-1 ring-white/10">
										{item.author.slice(0, 2).toUpperCase()}
									</div>
									<div class="min-w-0">
										<div class="flex items-center gap-1.5">
											<a href="/@{item.author}" class="truncate text-xs font-black text-white hover:text-primary">u/{item.author}</a>
											{#if item.author_role}<span class="rounded bg-primary/15 px-1 py-px text-[8px] font-black tracking-wider text-primary uppercase">{item.author_role}</span>{/if}
										</div>
										<div class="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground/75">
											<span>{item.time}</span>
											<span class="hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[9px] font-black tracking-widest text-zinc-400 uppercase sm:inline">{item.flair ?? item.category}</span>
										</div>
									</div>
									<button class="ml-auto grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-white/5 hover:text-white" aria-label="Post options">
										<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4"><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></svg>
									</button>
								</div>

								<a href="/community/{item.slug}" class="group/title block w-full text-left">
									<h3 class="mb-1 text-base leading-tight font-bold transition-colors group-hover/title:text-primary lg:mb-2 lg:text-xl">{item.title}</h3>
								</a>

								<div class="mb-3">
									<span class="inline-flex h-5 items-center rounded-md border border-border bg-muted/30 px-3 text-[10px] font-bold text-muted-foreground">{item.category}</span>
								</div>

								<div class="mb-3 overflow-hidden text-[0.95rem] leading-relaxed break-words text-muted-foreground">
									<p class="line-clamp-3">{item.content}</p>
								</div>

								{#if item.media?.length}
									<div class="mb-3 {item.media.length > 1 ? 'grid grid-cols-2 gap-2' : ''}">
										{#each item.media as asset}
											<a href="/community/{item.slug}" class="post-media block overflow-hidden rounded-xl border border-white/5 bg-black/40">
												<img src={asset.url} alt={asset.alt ?? ''} loading="lazy" />
											</a>
										{/each}
									</div>
								{/if}

								{#if item.anime}
									<a href="/anime/{item.anime.slug}" class="mb-3 flex max-w-md items-center gap-3 rounded-xl border border-white/5 bg-white/5 p-2 transition-colors hover:border-primary/30 hover:bg-white/[0.07]">
										<img src={item.anime.cover} alt="" loading="lazy" class="h-16 w-12 rounded-lg object-cover" />
										<span class="min-w-0">
											<span class="block truncate text-sm font-bold text-white">{item.anime.title}</span>
											<span class="block text-[11px] font-bold text-muted-foreground">{item.anime.year ?? ''}{item.anime.genres?.length ? ` · ${item.anime.genres.join(', ')}` : ''}</span>
										</span>
									</a>
								{/if}

								<div class="flex items-center gap-3 text-[11px] font-bold text-muted-foreground">
									<a href="/community/{item.slug}" class="flex items-center gap-1.5 transition-colors hover:text-white">
										<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
										{item.comments}
									</a>
									<span class="flex items-center gap-1.5">
										<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
										{item.views}
									</span>
									<button class="flex items-center gap-1.5 transition-colors hover:text-white" aria-label="Share post">
										<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="m16 6-4-4-4 4" /><path d="M12 2v13" /></svg>
									</button>
								</div>
							</div>
						</div>
					</li>
				{:else}
					<li class="rounded-xl border border-dashed border-border/60 py-16 text-center text-sm text-muted-foreground">No posts yet.</li>
				{/each}
			</ul>

			<div class="mt-6 flex justify-center">
				<button
onclick={loadMore}
disabled={loadingMore || exhausted}
class="flex items-center gap-2 rounded-full border border-border/60 px-5 py-2 text-[11px] font-black tracking-widest text-muted-foreground uppercase transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5"><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></svg>
					{exhausted ? 'No More Posts' : loadingMore ? 'Loading…' : 'Load More'}
				</button>
			</div>
		</div>

		<aside class="hidden flex-col gap-4 lg:flex">
			<div class="relative overflow-hidden rounded-xl border border-border/40 bg-card p-5">
				<div class="pointer-events-none absolute -top-6 -right-6 opacity-10">
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-32"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="4" /><path d="M12 2v4" /><path d="M12 18v4" /><path d="M2 12h4" /><path d="M18 12h4" /></svg>
				</div>
				<h2 class="text-lg font-black tracking-tight text-primary uppercase italic">Anime Hub</h2>
				<p class="mt-1 text-xs leading-relaxed text-muted-foreground">The best place to discover your favorite series, share art, and connect with fans.</p>
				<div class="mt-4 grid grid-cols-2 gap-3 border-t border-border/40 pt-4">
					<div>
						<p class="text-sm font-black text-white">110.2K</p>
						<p class="text-[9px] font-black tracking-widest text-muted-foreground uppercase">Members</p>
					</div>
					<div>
						<p class="text-sm font-black text-white">410.2K</p>
						<p class="text-[9px] font-black tracking-widest text-muted-foreground uppercase">Online Now</p>
					</div>
				</div>
			</div>

			<div class="rounded-xl border border-border/40 bg-card p-4">
				<div class="mb-3 flex items-center justify-between">
					<h2 class="text-[11px] font-black tracking-widest text-muted-foreground uppercase">Topics</h2>
					<span class="text-muted-foreground">
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
					</span>
				</div>
				<ul class="space-y-1">
					{#each topics as topic}
						<li>
							<button
								class="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-bold transition-colors {category === topic.name
									? 'bg-primary/15 text-primary'
									: 'text-muted-foreground hover:bg-white/5 hover:text-white'}"
								onclick={() => (category = topic.name)}
							>
								<span class="flex items-center gap-2">
									{#if category === topic.name}
										<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3"><circle cx="12" cy="12" r="3" /></svg>
									{/if}
									{topic.name}
								</span>
								<span class="text-[10px] font-black tabular-nums opacity-70">{topic.count}</span>
							</button>
						</li>
					{/each}
				</ul>
			</div>

			<div class="rounded-xl border border-border/40 bg-card p-4">
				<div class="mb-3 flex items-center justify-between">
					<h2 class="flex items-center gap-1.5 text-[11px] font-black tracking-widest text-muted-foreground uppercase">
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" class="size-3.5 text-primary"><path d="M8 1v6H2v4h6v6h4v-6h6V7h-6V1z" /></svg>
						Top This Week
					</h2>
					<button class="text-[9px] font-black tracking-widest text-muted-foreground uppercase hover:text-white">Hall of Fame</button>
				</div>
				<ul class="space-y-1.5">
					{#each topWeek as person}
						<li class="flex items-center gap-2 rounded-lg px-1 py-1">
							<span class="w-4 text-center text-[10px] font-black tabular-nums {person.tone}">{person.rank}</span>
							<div class="grid size-7 place-items-center rounded-md bg-gradient-to-br from-zinc-700 to-zinc-900 text-[9px] font-black text-white ring-1 ring-white/10">
								{person.name.slice(0, 2).toUpperCase()}
							</div>
							<div class="min-w-0 flex-1">
								<p class="truncate text-[11px] font-bold text-white">{person.name}</p>
								<p class="text-[9px] font-bold text-muted-foreground/70">{person.xp} XP</p>
							</div>
							<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3 text-zinc-600"><path d="M7 17 17 7" /><path d="M7 7h10v10" /></svg>
						</li>
					{/each}
				</ul>
			</div>
		</aside>
	</div>
</div>

<style>
.post-media img {
display: block;
width: 100%;
max-height: 420px;
object-fit: contain;
background: #000;
transition: transform 0.3s ease;
}
.post-media:hover img {
transform: scale(1.01);
}
</style>
