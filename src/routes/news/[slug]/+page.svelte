<script lang="ts">
	import { page } from '$app/state';
	import CommentsSection from '$lib/components/CommentsSection.svelte';

	const data = $derived(page.data as any);
	const article = $derived(data.article);
</script>

<svelte:head>
	<title>{article?.title} — ReAnime</title>
	<meta name="description" content={article?.excerpt} />
	<meta property="og:type" content="article" />
	<meta property="og:title" content={article?.title} />
	<meta property="og:image" content={article?.image} />
	<meta property="article:published_time" content={article?.published_at} />
</svelte:head>

{#if article}
	<article class="mx-auto max-w-3xl px-4 pt-20 pb-10">
		<a href="/news" class="mb-4 inline-flex items-center gap-1 text-xs font-semibold text-zinc-400 transition-colors hover:text-white">
			<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5"><path d="m15 18-6-6 6-6"></path></svg>
			All news
		</a>

		<div class="mb-3 flex items-center gap-2 text-[11px] font-bold tracking-widest uppercase">
			<span class="rounded bg-primary/15 px-2 py-0.5 text-primary">{article.category}</span>
			<span class="text-zinc-500">{article.time}</span>
		</div>

		<h1 class="text-2xl leading-tight font-black text-white sm:text-3xl">{article.title}</h1>

		<div class="mt-3 flex items-center gap-2 text-xs text-zinc-500">
			<img src={article.author_avatar || '/rover.jpg'} alt="" class="size-6 rounded-full bg-zinc-800 object-cover" />
			<span class="font-semibold text-zinc-300">{article.author}</span>
			<span class="text-zinc-700">·</span>
			<span>{article.views} views</span>
		</div>

		{#if article.image}
			<div class="mt-5 overflow-hidden rounded-xl border border-white/5">
				<img src={article.image} alt="" class="w-full object-cover" />
			</div>
		{/if}

		<div class="prose-invert mt-6 space-y-4 text-[15px] leading-relaxed text-zinc-300">
			{#each article.body ?? [] as block}
				{#if typeof block === 'string'}
					<p>{block}</p>
				{:else if block.type === 'h2'}
					<h2 class="mt-6 text-lg font-bold text-white">{block.text}</h2>
				{:else if block.type === 'quote'}
					<blockquote class="border-l-2 border-primary pl-4 text-zinc-400 italic">{block.text}</blockquote>
				{:else if block.type === 'list'}
					<ul class="list-disc space-y-1 pl-5">
						{#each block.items ?? [] as item}<li>{item}</li>{/each}
					</ul>
				{:else}
					<p>{block.text}</p>
				{/if}
			{/each}
		</div>

		<div class="mt-8 flex flex-wrap gap-2">
			{#each article.tags ?? [] as tag}
				<span class="rounded border border-white/10 px-2 py-0.5 text-[11px] font-semibold text-zinc-400">#{tag}</span>
			{/each}
		</div>

		<div class="mt-8">
			<CommentsSection targetType="news" targetId={article.slug} title="Comments" embedded />
		</div>

		{#if data.more?.length}
			<section class="mt-10">
				<h2 class="mb-4 flex items-center gap-2 text-sm font-bold text-white">
					<span class="h-4 w-1 rounded-full bg-primary"></span> More news
				</h2>
				<div class="grid gap-4 sm:grid-cols-3">
					{#each data.more as other (other.slug)}
						<a href="/news/{other.slug}" class="group overflow-hidden rounded-xl border border-white/5 bg-[#0a0a0a]">
							<div class="aspect-video overflow-hidden">
								<img src={other.image} alt="" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
							</div>
							<h3 class="line-clamp-2 p-3 text-xs leading-snug font-bold text-white group-hover:text-primary">{other.title}</h3>
						</a>
					{/each}
				</div>
			</section>
		{/if}
	</article>
{/if}
