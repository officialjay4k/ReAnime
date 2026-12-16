<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const featured = $derived(data.data?.[0]);
	const rest = $derived((data.data ?? []).slice(1));
</script>

<svelte:head>
	<title>News — Re:ANIME</title>
	<meta name="description" content="Anime news, release announcements and industry coverage." />
</svelte:head>

<div class="px-4 pt-20 pb-10 sm:px-6">
	<header class="mb-8 flex items-end justify-between">
		<div>
			<h1 class="text-3xl font-black tracking-tight text-white sm:text-4xl">News</h1>
			<p class="mt-1 text-sm text-zinc-500">Announcements, releases and industry coverage</p>
		</div>
		<a href="/news/feed.xml" class="hidden text-xs font-semibold text-zinc-400 transition-colors hover:text-white sm:block">RSS</a>
	</header>

	{#if featured}
		<a href="/news/{featured.slug}" class="group mb-8 block overflow-hidden rounded-2xl border border-white/5 bg-[#0a0a0a]">
			<div class="grid gap-0 md:grid-cols-2">
				<div class="relative aspect-video overflow-hidden md:aspect-auto">
					<img src={featured.image} alt="" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
					<div class="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent md:bg-gradient-to-r"></div>
				</div>
				<div class="flex flex-col justify-center p-5 sm:p-8">
					<div class="mb-3 flex items-center gap-2 text-[11px] font-bold tracking-widest uppercase">
						<span class="rounded bg-primary/15 px-2 py-0.5 text-primary">{featured.category}</span>
						<span class="text-zinc-500">{featured.time}</span>
					</div>
					<h2 class="text-xl leading-tight font-bold text-white transition-colors group-hover:text-primary sm:text-2xl">{featured.title}</h2>
					<p class="mt-3 line-clamp-3 text-sm leading-relaxed text-zinc-400">{featured.excerpt}</p>
					<div class="mt-4 flex items-center gap-2 text-xs text-zinc-500">
						<img src={featured.author_avatar || '/placeholder.svg'} alt="" class="size-5 rounded-full bg-zinc-800 object-cover" />
						{featured.author}
						<span class="text-zinc-700">·</span>
						{featured.views} views
					</div>
				</div>
			</div>
		</a>
	{/if}

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each rest as article (article.slug)}
			<a href="/news/{article.slug}" class="group flex flex-col overflow-hidden rounded-xl border border-white/5 bg-[#0a0a0a] transition duration-300 hover:-translate-y-1 hover:border-white/15">
				<div class="relative aspect-video overflow-hidden">
					<img src={article.image} alt="" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
					<span class="absolute top-2 left-2 rounded bg-black/80 px-2 py-0.5 text-[10px] font-bold tracking-widest text-primary uppercase">{article.category}</span>
				</div>
				<div class="flex flex-1 flex-col p-4">
					<h3 class="line-clamp-2 text-sm leading-snug font-bold text-white transition-colors group-hover:text-primary">{article.title}</h3>
					<p class="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-zinc-500">{article.excerpt}</p>
					<div class="mt-3 flex items-center gap-2 text-[11px] text-zinc-600">
						<span>{article.author}</span>
						<span>·</span>
						<span>{article.time}</span>
						<span class="ml-auto">{article.views} views</span>
					</div>
				</div>
			</a>
		{/each}
	</div>

	{#if (data.totalPages ?? 1) > 1}
		<nav class="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
			{#each Array(data.totalPages) as _, i}
				<a
					href="/news?page={i + 1}"
					class="flex size-9 items-center justify-center rounded-full text-sm font-bold {i + 1 === data.page
						? 'bg-primary text-black'
						: 'border border-white/10 text-zinc-300 hover:border-white/30 hover:text-white'}">{i + 1}</a
				>
			{/each}
		</nav>
	{/if}
</div>
