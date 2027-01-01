<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { renderMarkdown } from '$lib/markdown';
	import { decorUrl } from '$lib/decor';
	import CommentsSection from '$lib/components/CommentsSection.svelte';
	import { shareDescription as shareDescriptionOf, shareImageUrl } from '$lib/share';
	import Avatar from '$lib/components/Avatar.svelte';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import RankedName from '$lib/components/RankedName.svelte';
	import RankTag from '$lib/components/RankTag.svelte';
	import DonatorBadge from '$lib/components/DonatorBadge.svelte';
	import { rankColor } from '$lib/rank';
	import { menuGlass } from '$lib/glass';

	const data = $derived(page.data as any);
	const thread = $derived(data.post ?? data.thread ?? data);
	const categories = $derived((data.categories ?? []) as { name: string; count?: number }[]);
	const topWeek = $derived((data.topWeek ?? []) as any[]);

	const formatCount = (n: number) =>
		n >= 1_000_000
			? `${(n / 1_000_000).toFixed(1)}M`
			: n >= 1000
				? `${(n / 1000).toFixed(1)}k`
				: String(n);

	const mine = $derived(
		Boolean(session.user && thread?.author_id && session.user.id === thread.author_id)
	);

	async function removeThread() {
		const res = await fetch(`/api/v1/community/posts/${thread?.id ?? page.params.slug}`, {
			method: 'DELETE'
		}).catch(() => null);
		if (!res?.ok) {
			toasts.push('Thread', 'Could not delete that thread.', 'error');
			return;
		}
		goto('/community');
	}

	const body = $derived(renderMarkdown(thread?.content ?? ''));

	const shareUrl = $derived(`https://ch.4kun.top/community/${thread?.id ?? page.params.slug}`);
	const shareDescription = $derived(shareDescriptionOf(thread?.content));
	const shareImage = $derived(shareImageUrl(thread?.image || thread?.cover));
	const avatar = $derived(thread?.author_avatar || thread?.authorPfp || '/rover.jpg');
	const level = $derived(Number(thread?.author_level ?? 1));

	let voted = $state(false);
	let votes = $state(0);
	$effect(() => {
		voted = Boolean(Number(thread?.user_vote ?? 0));
		votes = Number(thread?.votes ?? 0);
	});

	async function upvote() {
		const res = await post(`/api/v1/community/posts/${thread.id}/vote`, {}).catch(() => null);
		if (!res || (res as any).success === false) {
			toasts.push('Sign in to vote', 'error');
			return;
		}
		voted = !voted;
		votes = Number(thread.votes ?? 0) + (voted ? 1 : 0);
	}

	async function share() {
		const url = `${location.origin}/community/${thread.id}`;
		if (navigator.share) {
			await navigator.share({ title: thread.title, url }).catch(() => {});
			return;
		}
		await navigator.clipboard.writeText(url).catch(() => {});
		toasts.push('Link copied', 'success');
	}

	let optionsOpen = $state(false);
	let editing = $state(false);
	let editTitle = $state('');
	let editBody = $state('');
	let saving = $state(false);

	function openEdit() {
		editTitle = String(thread?.title ?? '');
		editBody = String(thread?.content ?? '');
		editing = true;
		optionsOpen = false;
	}

	async function saveEdit() {
		saving = true;
		const res = await fetch(`/api/v1/community/posts/${thread?.id ?? page.params.slug}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ title: editTitle, content: editBody })
		}).catch(() => null);
		saving = false;
		if (!res?.ok) {
			toasts.push('Edit failed', 'Could not save your changes.', 'error');
			return;
		}
		editing = false;
		location.reload();
	}
</script>

<svelte:head>
	<title>{thread?.title} — CloudHub Community</title>
	<meta name="description" content={shareDescription} />
	<link rel="canonical" href={shareUrl} />
	<meta property="og:type" content="article" />
	<meta property="og:site_name" content="CloudHub" />
	<meta property="og:title" content={thread?.title} />
	<meta property="og:description" content={shareDescription} />
	<meta property="og:url" content={shareUrl} />
	<meta property="og:image" content={shareImage} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={thread?.title} />
	<meta name="twitter:description" content={shareDescription} />
	{#if thread?.author}<meta property="article:author" content={thread.author} />{/if}
	{#if thread?.created_at}<meta
			property="article:published_time"
			content={thread.created_at}
		/>{/if}
</svelte:head>

<div class="mx-auto max-w-[1240px] px-4 pt-20 pb-16 sm:px-6">
	<div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
		<div class="min-w-0 lg:col-span-8">
			<a
				href="/community"
				aria-label="Back to community"
				class="mb-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-zinc-400 transition hover:border-white/25 hover:text-white"
			>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					class="h-4 w-4"
					aria-hidden="true"><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg
				>
			</a>

			<article class="rounded-xl border border-white/5 bg-white/[0.02] p-5 sm:p-6">
				<header class="flex items-start gap-3">
					<div class="relative h-11 w-11 shrink-0">
						{#if thread?.author_effect}<ProfileEffect
								id={thread.author_effect}
								layer="behind"
							/>{/if}
						<a
							class="relative block h-full w-full overflow-hidden rounded-full border border-white/10 bg-zinc-800"
							href={`/@${thread?.author}`}
						>
							<Avatar
								src={avatar}
								name={thread?.author}
								frame={thread?.author_frame}
								size={44}
								class="rounded-full"
							/>
						</a>
					</div>
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-2">
							<a
								href={`/@${thread?.author}`}
								class="min-w-0 max-w-[16rem] truncate text-sm font-bold text-white transition hover:text-primary"
							>
								<RankedName
									name={thread?.author_display_name ?? thread?.author ?? ''}
									{level}
									color={thread?.author_rn_color || rankColor(level)}
									cls={thread?.author_rn_class ?? ''}
									delay={thread?.author_rn_delay ?? '0s'}
								/>
							</a>
							<RankTag {level} />
							{#if thread?.author_donator}<DonatorBadge />{/if}
							{#if thread?.category}
								<span
									class="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold tracking-wider text-zinc-300 uppercase"
									>{thread.category}</span
								>
							{/if}
						</div>
						<p class="mt-0.5 text-[11px] text-zinc-500">{thread?.time ?? ''}</p>
					</div>
				</header>

				<h1 class="mt-4 text-xl leading-tight font-black text-white sm:text-2xl">
					{thread?.title}
				</h1>
				{#if thread?.flair}
					<span
						class="mt-3 inline-flex rounded-md bg-primary/15 px-2 py-1 text-[11px] font-bold text-primary"
						>{thread.flair}</span
					>
				{/if}

				<div class="prose prose-invert mt-4 max-w-none text-sm leading-relaxed text-zinc-300">
					{#if editing}
						<div class="mt-4 space-y-2 rounded-lg border border-primary/30 bg-white/[0.02] p-3">
							<input
								class="w-full rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
								aria-label="Post title"
								bind:value={editTitle}
							/>
							<textarea
								class="min-h-32 w-full rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"
								aria-label="Post body"
								bind:value={editBody}
							></textarea>
							<div class="flex justify-end gap-2">
								<button
									type="button"
									class="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300"
									onclick={() => (editing = false)}>Cancel</button
								>
								<button
									type="button"
									class="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-black disabled:opacity-60"
									disabled={saving}
									onclick={saveEdit}>Save changes</button
								>
							</div>
						</div>
					{/if}
					{@html body}
				</div>

				<div class="mt-5 flex items-center gap-2 border-t border-white/5 pt-4">
					<button
						type="button"
						onclick={upvote}
						class="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold transition hover:border-white/25 {voted
							? 'text-primary'
							: 'text-zinc-300'}"
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							class="h-3.5 w-3.5"
							aria-hidden="true"><path d="m5 12 7-7 7 7" /><path d="M12 19V5" /></svg
						>
						{votes || 0}
					</button>
					<a
						href="#comments"
						class="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-white/25"
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							class="h-3.5 w-3.5"
							aria-hidden="true"
							><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg
						>
						{thread?.comments ?? 0}
					</a>
					<div class="relative">
						<button
							type="button"
							aria-label="Post options"
							aria-expanded={optionsOpen}
							onclick={() => (optionsOpen = !optionsOpen)}
							class="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-white/25"
						>
							<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"
								><circle cx="8" cy="3" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle
									cx="8"
									cy="13"
									r="1.4"
								/></svg
							>
						</button>
						{#if optionsOpen}
							<div
								{@attach menuGlass({ radius: 8 })}
								class="lg-frost absolute right-0 z-40 mt-2 w-40 overflow-hidden rounded-lg border border-white/10 bg-[#0b0b0d] py-1 shadow-xl"
								role="menu"
							>
								<a
									role="menuitem"
									class="block px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/5"
									href={`/community/${thread?.id ?? page.params.slug}`}>View Post</a
								>
								{#if mine}
									<button
										role="menuitem"
										type="button"
										class="block w-full px-3 py-1.5 text-left text-xs font-semibold text-zinc-300 hover:bg-white/5"
										onclick={openEdit}>Edit Post</button
									>
									<button
										role="menuitem"
										type="button"
										class="block w-full px-3 py-1.5 text-left text-xs font-semibold text-red-400 hover:bg-white/5"
										onclick={removeThread}>Delete Post</button
									>
								{:else}
									<button
										role="menuitem"
										type="button"
										class="block w-full px-3 py-1.5 text-left text-xs font-semibold text-zinc-300 hover:bg-white/5"
										onclick={() =>
											toasts.push('Reported', 'Thanks, a moderator will look at it.', 'success')}
										>Report Post</button
									>
								{/if}
							</div>
						{/if}
					</div>
				</div>
			</article>

			<section id="comments" class="mt-6">
				<CommentsSection targetType="post" targetId={thread?.id ?? ''} title="Comments" embedded />
			</section>
		</div>

		<aside class="hidden space-y-6 lg:col-span-4 lg:block">
			<div
				class="relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-lg shadow-primary/5"
			>
				<div class="mb-3 flex items-center gap-2">
					<span class="h-2 w-2 rounded-full bg-primary"></span>
					<span class="text-[10px] font-black tracking-widest text-primary uppercase">Online</span>
				</div>
				<h2 class="mb-2 text-2xl font-black tracking-tight uppercase italic">
					Anime<span class="text-primary">Hub</span>
				</h2>
				<p class="mb-6 text-sm font-medium text-muted-foreground">
					The best place to discuss your favorite series, share art, and connect with fans.
				</p>
				<div class="grid grid-cols-2 gap-4">
					<div>
						<span class="block text-2xl font-black text-foreground"
							>{formatCount(Number(data.stats?.online ?? 0))}</span
						>
						<span class="text-[10px] font-bold tracking-widest text-muted-foreground uppercase"
							>Online Now</span
						>
					</div>
					<div>
						<span class="block text-2xl font-black text-foreground"
							>{formatCount(Number(data.stats?.members ?? 0))}</span
						>
						<span class="text-[10px] font-bold tracking-widest text-muted-foreground uppercase"
							>Members</span
						>
					</div>
				</div>
			</div>

			<div class="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
				<div class="border-b border-border/40 bg-muted/20 p-5">
					<span
						class="flex items-center gap-2 text-xs font-black tracking-widest text-muted-foreground uppercase"
						><span class="text-primary">#</span> Topics</span
					>
				</div>
				<div class="space-y-1 p-2">
					<a
						href="/community"
						class="flex items-center justify-between rounded-lg border border-transparent p-3 text-muted-foreground transition hover:border-border hover:bg-muted/30 hover:text-foreground"
					>
						<span class="flex items-center gap-3 text-sm font-bold">All Posts</span>
					</a>
					{#each categories as topic}
						<a
							href={`/community?category=${encodeURIComponent(topic.name)}`}
							class="flex items-center justify-between rounded-lg border border-transparent p-3 text-muted-foreground transition hover:border-border hover:bg-muted/30 hover:text-foreground"
						>
							<span class="flex items-center gap-3 text-sm font-bold">
								<span
									class="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-xs font-bold"
									>#</span
								>
								{topic.name}
							</span>
							{#if topic.count}<span class="text-[10px] font-bold opacity-70">{topic.count}</span
								>{/if}
						</a>
					{/each}
				</div>
			</div>

			{#if topWeek.length}
				<div class="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
					<div
						class="flex h-14 items-center justify-between border-b border-border/40 bg-gradient-to-r from-amber-500/10 via-transparent to-transparent px-5"
					>
						<span class="flex items-center gap-2 text-xs font-black tracking-widest uppercase">
							<span class="text-amber-400">👑</span> Top This Week
						</span>
						<a
							href="/leaderboard"
							class="text-[10px] font-bold text-muted-foreground uppercase hover:text-white"
							>Hall of Fame</a
						>
					</div>
					<ol class="divide-y divide-border/30">
						{#each topWeek as person, __key (person.rank + ':' + __key)}
							<li class="flex items-center gap-3 px-5 py-3">
								<span class="w-4 text-sm font-black text-muted-foreground">{person.rank}</span>
								<img
									src={decorUrl(person.avatar) || '/rover.jpg'}
									alt=""
									class="h-9 w-9 rounded-full border border-white/10 bg-zinc-800 object-cover"
								/>
								<a href={`/@${person.username}`} class="min-w-0 flex-1">
									<span class="block truncate text-sm font-bold text-white">{person.display}</span>
									<span class="block text-[10px] text-muted-foreground uppercase"
										>{person.username}</span
									>
								</a>
								<span class="text-xs font-bold text-primary">{person.xp}</span>
							</li>
						{/each}
					</ol>
				</div>
			{/if}
		</aside>
	</div>
</div>

<style>
	/* Upstream frames article media at 320px tall and centres it in the flow. */
	.prose :global(img) {
		display: block;
		margin: 1rem auto 0;
		max-height: 320px;
		width: auto;
		max-width: 100%;
		border-radius: 12px;
		object-fit: contain;
	}
</style>
