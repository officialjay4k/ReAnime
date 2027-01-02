<script lang="ts">
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import '$lib/vendor/news.css';
	import { etDateShort } from '$lib/time';
	import { menuGlass } from '$lib/glass';

	const data = $derived(page.data as any);
	const articles = $derived<any[]>(data.data ?? []);

	const SORTS = ['Newest first', 'Oldest first'] as const;

	/** The tabs are the categories the feed actually publishes; upstream's
	 *  fixed list would leave six of seven tabs permanently empty. */
	const tabs = $derived<string[]>([
		'All',
		...new Set(articles.map((a) => String(a.badge ?? a.category ?? '').trim()).filter(Boolean))
	]);
	const wanted = page.url.searchParams.get('category') ?? '';
	let tab = $state(wanted ? wanted[0].toUpperCase() + wanted.slice(1) : 'All');
	let query = $state('');
	let sort = $state<(typeof SORTS)[number]>('Newest first');
	let sortOpen = $state(false);
	let shown = $state(40);

	const visible = $derived(
		articles
			.filter((a) => {
				if (tab === 'All') return true;
				const badge = (a.badge ?? '').toLowerCase();
				return badge === tab.toLowerCase() || badge === tab.replace(/s$/, '').toLowerCase();
			})
			.filter((a) => !query.trim() || a.title.toLowerCase().includes(query.trim().toLowerCase()))
			.sort((a, b) =>
				sort === 'Newest first'
					? Date.parse(b.published_at) - Date.parse(a.published_at)
					: Date.parse(a.published_at) - Date.parse(b.published_at)
			)
	);

	const page_ = $derived(visible.slice(0, shown));
	const heroOf = (a: any) => a?.hero ?? articles[0]?.hero ?? '';

	function shortDate(iso: string) {
		return etDateShort(iso);
	}
</script>

<svelte:head>
	<title>News &amp; Updates · Re:ANIME</title>
	<meta name="description" content="Announcements, updates and seasonal guides from the team." />
</svelte:head>

<div
	class="relative sb-bleed sb-bleed-bg -mt-16 h-52 w-full overflow-hidden bg-[#0a0b10] pt-16 sm:h-60"
>
	<div class="sb-bleed-layer pointer-events-none absolute inset-0 z-0">
		{#if heroOf(articles[0])}
			<img
				class="hero-blur-layer absolute inset-0 h-full w-full"
				src={heroOf(articles[0])}
				alt=""
				fetchpriority="high"
			/>
		{/if}
		<div
			class="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/70 to-[#06070a]/30"
		></div>
	</div>
	<div
		class="absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl items-end justify-center px-4 pb-6 sm:px-6 md:px-8"
	>
		<div class="text-center">
			<h1
				class="flex items-center justify-center gap-2.5 text-3xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-4xl"
			>
				News
			</h1>
			<p class="mt-1 text-xs font-medium text-gray-400 sm:text-sm">
				Announcements, updates and seasonal guides from the team
			</p>
		</div>
	</div>
</div>

<div class="mx-auto min-h-screen max-w-7xl pb-12">
	<div class="px-4 pt-2 pb-8 sm:px-6 md:px-8">
		<div class="news-controls">
			<nav class="news-tabs" aria-label="Categories">
				{#each tabs as t}
					<button
						type="button"
						class="news-tab"
						class:is-active={tab === t}
						onclick={() => {
							tab = t;
							const url = new URL(location.href);
							if (t === 'All') url.searchParams.delete('category');
							else url.searchParams.set('category', t.toLowerCase());
							replaceState(url, {});
						}}
					>
						{t}
					</button>
				{/each}
			</nav>
			<div class="news-tools">
				<label class="news-search">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="24"
						height="24"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.25"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						class="size-4 shrink-0 text-zinc-500"
					>
						<path d="m21 21-4.34-4.34"></path>
						<circle cx="11" cy="11" r="8"></circle>
					</svg>
					<input
						type="search"
						placeholder="Search news"
						autocomplete="off"
						aria-label="Search news"
						bind:value={query}
					/>
				</label>
				<div class="relative">
					<button
						type="button"
						class="news-sort"
						aria-haspopup="listbox"
						aria-expanded={sortOpen}
						onclick={() => (sortOpen = !sortOpen)}
					>
						{sort}
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.5"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="size-3.5 transition-transform duration-200 {sortOpen ? 'rotate-180' : ''}"
						>
							<path d="m6 9 6 6 6-6"></path>
						</svg>
					</button>
					{#if sortOpen}
						<div {@attach menuGlass({ radius: 8 })} class="lg-frost news-menu" role="listbox">
							{#each SORTS as s}
								<button
									type="button"
									class="news-menu-item"
									class:is-active={sort === s}
									role="option"
									aria-selected={sort === s}
									onclick={() => {
										sort = s;
										sortOpen = false;
									}}
								>
									{s}
								</button>
							{/each}
						</div>
					{/if}
				</div>
			</div>
		</div>

		<h2 class="sr-only">Articles</h2>
		{#if !page_.length}
			<p class="py-16 text-center text-sm text-muted-foreground/75">
				{#if query.trim()}No articles match that.{:else}No {tab === 'All'
						? 'articles'
						: tab.toLowerCase()} yet.{/if}
			</p>
		{/if}
		<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5">
			{#each page_ as article, __key (article.slug + ':' + __key)}
				<li class="news-card-item">
					<a href={`/news/${article.slug}`} class="news-card" data-appkit-preload-data="hover">
						<div class="news-thumb">
							{#if article.hero}
								<div class="news-thumb-blur" style={`background-image: url(${article.hero})`}></div>
								<img
									src={article.hero}
									srcset={article.srcset || undefined}
									sizes={article.sizes || undefined}
									alt=""
									class="news-thumb-img"
									loading="eager"
									decoding="async"
									onerror={(e) =>
										((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')}
								/>
							{:else}
								<div class="news-thumb-empty"></div>
							{/if}
							{#if article.featured}
								<span class="news-featured">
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
										class="h-3 w-3"
									>
										<path
											d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"
										></path>
									</svg>
									Featured</span
								>
							{/if}
							<span class="news-badge">{article.badge}</span>
						</div>
						<div class="news-body">
							<h3 class="news-title">{article.title}</h3>
							<p class="news-desc">Written by {article.byline || article.source}</p>
							<div class="news-meta">
								<span class="news-date"
									>{article.date_display || shortDate(article.published_at)}</span
								>
								{#if article.author_avatar}
									<span class="news-author">
										<img src={article.author_avatar} alt="" loading="eager" />
										<span class="news-author-name">{article.author || article.source}</span>
									</span>
								{/if}
							</div>
						</div>
					</a>
				</li>
			{:else}
				<li
					class="col-span-full rounded-xl border border-white/10 bg-white/[0.02] px-6 py-10 text-center text-sm text-zinc-500"
				>
					{query.trim() ? `No articles match “${query.trim()}”.` : `No articles in ${tab} yet.`}
				</li>
			{/each}
		</ul>
		{#if shown < visible.length}
			<div class="flex justify-center py-8">
				<button
					type="button"
					class="rounded-full border border-white/15 bg-white/5 px-6 py-2.5 text-xs font-black tracking-[0.18em] text-white uppercase transition hover:border-white/35 hover:bg-white/10"
					onclick={() => (shown += 12)}
				>
					Show more
				</button>
			</div>
		{/if}
	</div>
</div>

<style>
/* The card classes were carried over from the reference markup without their
   stylesheet, so the list rendered as bare text. These rules are the card the
   reference draws: image band, clamped title, byline, date on the baseline. */
.news-card {
display: flex;
height: 100%;
flex-direction: column;
overflow: hidden;
border: 1px solid rgba(255, 255, 255, 0.07);
border-radius: 14px;
background: rgba(255, 255, 255, 0.03);
text-decoration: none;
transition:
transform 0.25s ease,
border-color 0.25s ease,
background 0.25s ease;
}
.news-card:hover {
transform: translateY(-3px);
border-color: color-mix(in srgb, var(--primary) 45%, transparent);
background: rgba(255, 255, 255, 0.055);
}
.news-thumb {
position: relative;
aspect-ratio: 16 / 9;
overflow: hidden;
background: #111116;
}
.news-thumb-blur {
position: absolute;
inset: 0;
transform: scale(1.15);
background-position: center;
background-size: cover;
opacity: 0.55;
filter: blur(18px) saturate(140%);
}
.news-thumb-img {
position: relative;
width: 100%;
height: 100%;
object-fit: cover;
}
.news-thumb-empty {
position: absolute;
inset: 0;
background: linear-gradient(135deg, #1b1b23, #0d0d12);
}
.news-badge {
position: absolute;
top: 8px;
left: 8px;
border-radius: 6px;
background: rgba(0, 0, 0, 0.66);
padding: 3px 8px;
font-size: 10px;
font-weight: 800;
letter-spacing: 0.08em;
text-transform: uppercase;
color: #fff;
-webkit-backdrop-filter: blur(4px);
backdrop-filter: blur(4px);
}
.news-featured {
position: absolute;
top: 8px;
right: 8px;
display: inline-flex;
align-items: center;
gap: 4px;
border-radius: 6px;
background: color-mix(in srgb, var(--primary) 88%, #000);
padding: 3px 8px;
font-size: 10px;
font-weight: 800;
text-transform: uppercase;
color: #08090c;
}
.news-body {
display: flex;
flex: 1;
flex-direction: column;
gap: 6px;
padding: 12px 12px 14px;
min-width: 0;
}
.news-title {
display: -webkit-box;
overflow: hidden;
margin: 0;
-webkit-box-orient: vertical;
-webkit-line-clamp: 2;
line-clamp: 2;
font-size: 14px;
font-weight: 700;
line-height: 1.35;
color: #fff;
}
.news-desc {
overflow: hidden;
margin: 0;
font-size: 11.5px;
color: #9ca3af;
white-space: nowrap;
text-overflow: ellipsis;
}
.news-meta {
display: flex;
align-items: center;
justify-content: space-between;
gap: 8px;
margin-top: auto;
padding-top: 4px;
font-size: 11px;
color: #6b7280;
}
.news-author {
display: inline-flex;
align-items: center;
gap: 6px;
min-width: 0;
}
.news-author img {
width: 18px;
height: 18px;
flex: none;
border-radius: 50%;
object-fit: cover;
}
.news-author-name {
overflow: hidden;
white-space: nowrap;
text-overflow: ellipsis;
}
@media (max-width: 640px) {
.news-body {
padding: 10px;
}
.news-title {
font-size: 13px;
}
.news-meta {
font-size: 10.5px;
}
}
</style>
