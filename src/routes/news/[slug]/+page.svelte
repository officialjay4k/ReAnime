<script lang="ts">
	import { page } from '$app/state';
	import CommentsSection from '$lib/components/CommentsSection.svelte';
	import '$lib/vendor/PostAnimeTags.BdWdJHHZ.css';

	const data = $derived(page.data as any);
	const article = $derived<any>(data.article);
	const related = $derived<any[]>(article?.related ?? []);
	// `body` arrives as HTML from a mirrored post and as a list of paragraphs from
	// the news API. Array bodies are always truthy, so testing truthiness put
	// every fetched article on the HTML branch and rendered nothing.
	const isMirror = $derived(typeof article?.body === 'string');
</script>

<svelte:head>
	<title>{article ? `${article.title} · CloudHub News` : 'News · CloudHub'}</title>
	<meta name="description" content={article?.lead || article?.excerpt} />
	<meta property="og:type" content="article" />
	<meta property="og:title" content={article?.title} />
	<meta property="og:image" content={article?.cover || article?.image} />
	{#if article?.datetime}<meta property="article:published_time" content={article.datetime} />{/if}
</svelte:head>

{#if article}
	<div class="relative sb-bleed-bg -mt-16 min-h-screen bg-[#06070a] pt-16 pb-14 text-gray-100">
		<header class="art-head mx-auto max-w-3xl px-4 pt-6 sm:px-6 lg:pt-8 c-10gs21q">
			<a href="/news" class="art-back c-10gs21q" style="--l: 0">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="24"
					height="24"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					class="size-4"
				>
					<path d="m15 18-6-6 6-6"></path>
				</svg>
				News
			</a>
			<div class="art-meta c-10gs21q" style="--l: 1">
				<a
					href={article.categoryHref || `/news?category=${(article.category || '').toLowerCase()}`}
					class="art-cat c-10gs21q">{article.category}</a
				>
				<span class="art-dot c-10gs21q" aria-hidden="true"></span>
				<time datetime={article.datetime}>{article.date}</time>
				{#if article.read}
					<span class="art-dot c-10gs21q" aria-hidden="true"></span>
					<span>{article.read}</span>
				{/if}
				{#if article.featured}
					<span class="art-dot c-10gs21q" aria-hidden="true"></span>
					<span class="art-featured c-10gs21q">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="currentColor"
							stroke="currentColor"
							stroke-width="0"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="size-3"
						>
							<path
								d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"
							></path>
						</svg>
						Featured
					</span>
				{/if}
			</div>
			<h1 class="art-title c-10gs21q" style="--l: 2">{article.title}</h1>
			{#if article.lead}
				<p class="art-lead c-10gs21q" style="--l: 3">{article.lead}</p>
			{/if}
			<div class="art-byline c-10gs21q" style="--l: 4">
				<a
					href={article.handle || `/@${article.author}`}
					class="art-avatar c-10gs21q"
					aria-label={`${article.author}'s profile`}
				>
					<img src={article.avatar || '/rover.jpg'} alt="" class="c-10gs21q" />
				</a>
				<div class="min-w-0">
					<div class="flex items-center gap-1.5">
						<a href={article.handle || `/@${article.author}`} class="art-author c-10gs21q"
							>{article.author}</a
						>
						{#if article.moderator}
							<div class="user-badges c-1vn252j">
								<div class="mod-shield c-1vn252j" title="Moderator">
									<svg
										xmlns="http://www.w3.org/2000/svg"
										viewBox="0 0 24 24"
										height="14"
										width="14"
										fill="#84cc16"
									>
										<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
										<path
											d="M9 12l2 2 4-4"
											fill="none"
											stroke="#000"
											stroke-width="2.5"
											stroke-linecap="round"
											stroke-linejoin="round"
										></path>
									</svg>
								</div>
							</div>
						{/if}
					</div>
					{#if article.handle}
						<div class="text-xs text-zinc-500">{article.handle}</div>
					{/if}
				</div>
			</div>
		</header>

		{#if article.cover}
			<figure class="art-cover mx-auto max-w-3xl px-4 sm:px-6 c-10gs21q">
				<div class="art-cover-box c-10gs21q">
					<img
						src={article.cover}
						srcset={article.coverSrcset || undefined}
						sizes={article.coverSizes || undefined}
						alt=""
						fetchpriority="high"
						class="c-10gs21q"
					/>
				</div>
			</figure>
		{/if}

		<div class="mx-auto max-w-3xl px-4 sm:px-6">
			{#if isMirror}
				<div class="news-prose art-body c-10gs21q">{@html article.body}</div>
			{:else}
				<div class="news-prose art-body c-10gs21q">
					{#each article.body ?? [] as block}
						{#if typeof block === 'string'}
							<p>{block}</p>
						{:else if block.type === 'h2'}
							<h2>{block.text}</h2>
						{:else if block.type === 'quote'}
							<blockquote>{block.text}</blockquote>
						{:else if block.type === 'list'}
							<ul>
								{#each block.items ?? [] as item}<li>{item}</li>{/each}
							</ul>
						{:else}
							<p>{block.text}</p>
						{/if}
					{/each}
				</div>
			{/if}

			{#if related.length}
				<section class="art-anime c-10gs21q">
					<h2 class="art-anime-title c-10gs21q">Anime in this article</h2>
					<div class="not-prose tags c-1um6ups">
						{#each related as rel, __key (rel.href + ':' + __key)}
							<a href={rel.href} title={rel.title.split('\n')[0]} class="tag c-1um6ups">
								<img
									class="tag-bg c-1um6ups"
									src={rel.cover}
									alt=""
									aria-hidden="true"
									loading="eager"
									decoding="async"
								/>
								<span class="tag-glass c-1um6ups" aria-hidden="true"></span>
								<img
									class="tag-cover c-1um6ups"
									src={rel.cover}
									alt=""
									loading="eager"
									decoding="async"
								/>
								<span class="tag-body c-1um6ups">
									<span class="tag-kicker c-1um6ups"
										>Anime{#if rel.score}<b class="tag-score c-1um6ups">★ {rel.score}</b>{/if}</span
									>
									<span data-anime-title="" class="tag-title c-1um6ups"
										>{rel.title.split('\n')[0]}</span
									>
									<span class="tag-meta c-1um6ups">
										{#if rel.year}<span class="c-1um6ups">{rel.year}</span>{/if}
										{#if rel.format}<span class="c-1um6ups">{rel.format}</span>{/if}
										{#if rel.episodes}<span class="c-1um6ups">{rel.episodes} ep</span>{/if}
										{#if rel.genres?.length}
											<span class="tag-genres c-1um6ups">{rel.genres.slice(0, 2).join(', ')}</span>
										{/if}
									</span>
								</span>
							</a>
						{/each}
					</div>
				</section>
			{/if}

			{#if article.tags?.length}
				<div class="art-tags c-10gs21q">
					{#each article.tags as tag, __key (tag + ':' + __key)}
						<a href={`/news?q=${tag.replace(/^#/, '')}`} class="art-tag c-10gs21q">{tag}</a>
					{/each}
				</div>
			{/if}
		</div>

		<section class="art-comments mx-auto max-w-3xl px-4 sm:px-6 c-1gtkt92" aria-label="Comments">
			<CommentsSection targetType="news" targetId={article.slug} title="Comments" />
		</section>
	</div>
{/if}
