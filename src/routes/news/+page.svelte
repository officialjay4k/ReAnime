<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const articles = $derived<any[]>(data.data ?? []);
	const cats = ['All', 'Announcements', 'Updates', 'Features', 'Seasonal', 'Community', 'Guides'];
	let tab = $state('All');
	let query = $state('');
	let sort = $state<'newest' | 'oldest'>('newest');

	const map: Record<string, string[]> = {
		Announcements: ['Announcement'],
		Updates: ['News', 'Rankings'],
		Features: ['Feature'],
		Seasonal: ['Seasonal', 'Release'],
		Community: ['Community'],
		Guides: ['Guide']
	};

	const visible = $derived(
		articles
			.filter((a) => tab === 'All' || (map[tab] ?? []).includes(a.category))
			.filter((a) => !query.trim() || a.title.toLowerCase().includes(query.trim().toLowerCase()))
			.sort((a, b) =>
				sort === 'newest'
					? Date.parse(b.published_at) - Date.parse(a.published_at)
					: Date.parse(a.published_at) - Date.parse(b.published_at)
			)
	);

	const dateOf = (v: string) =>
		new Date(v).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
</script>

<svelte:head>
	<title>News - Re:ANIME</title>
	<meta name="description" content="Announcements, updates and release news from the Re:ANIME team." />
</svelte:head>

<div class="px-6 pt-20 pb-16">
	<header class="text-center">
		<h1 class="text-[26px] font-extrabold tracking-tight text-white">News</h1>
		<p class="mt-1 text-[11px] text-zinc-500">Announcements, updates and release guides from the team</p>
	</header>

	<div class="mt-6 flex flex-wrap items-center justify-between gap-3">
		<nav class="flex flex-wrap items-center gap-4" aria-label="News categories">
			{#each cats as c}
				<button
					class="border-b-2 pb-1 text-[11px] font-semibold transition-colors {tab === c
						? 'border-primary text-white'
						: 'border-transparent text-zinc-500 hover:text-zinc-200'}">{c}</button
				>
			{/each}
		</nav>
		<div class="flex items-center gap-2">
			<input
				bind:value={query}
				placeholder="Type to search..."
				aria-label="Search news"
				class="w-52 rounded border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white outline-none placeholder:text-zinc-500 focus:border-primary/50"
			/>
			<select
				bind:value={sort}
				aria-label="Sort news"
				class="rounded border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-zinc-300 outline-none"
			>
				<option value="newest">Newest first</option>
				<option value="oldest">Oldest first</option>
			</select>
		</div>
	</div>

	<p class="mt-3 text-right text-[11px] text-zinc-600">{visible.length}</p>

	<div class="mt-2 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
		{#each visible as article (article.slug)}
			<a
				href="/news/{article.slug}"
				class="group flex flex-col overflow-hidden rounded-lg border border-white/[0.06] bg-[#0b0b0c] transition-colors hover:border-white/20"
			>
				<div class="relative aspect-video overflow-hidden bg-zinc-900">
					{#if article.hero}
						<img
							src={article.hero}
							alt=""
							class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
							loading="lazy"
						/>
					{/if}
					<span class="absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-primary uppercase">{article.category}</span>
				</div>
				<div class="flex flex-1 flex-col p-2.5">
					<h3 class="line-clamp-2 text-[12px] leading-snug font-bold text-zinc-100 transition-colors group-hover:text-primary">{article.title}</h3>
					<p class="mt-1.5 line-clamp-2 flex-1 text-[10px] leading-relaxed text-zinc-500">{article.excerpt}</p>
					<div class="mt-2 flex items-center justify-between text-[9px] text-zinc-600">
						<span>{dateOf(article.published_at)}</span>
						<span class="flex items-center gap-1"><span class="size-1 rounded-full bg-primary"></span>{article.category}</span>
					</div>
				</div>
			</a>
		{:else}
			<p class="col-span-full py-16 text-center text-[12px] text-zinc-500">No articles match that filter.</p>
		{/each}
	</div>

	{#if (data.totalPages ?? 1) > 1}
		<nav class="mt-10 flex items-center justify-center gap-2" aria-label="Pagination">
			{#each Array(data.totalPages) as _, i}
				<a
					href="/news?page={i + 1}"
					class="flex size-8 items-center justify-center rounded-full text-[11px] font-bold {i + 1 === data.page
						? 'bg-primary text-black'
						: 'border border-white/10 text-zinc-300 hover:border-white/30 hover:text-white'}">{i + 1}</a
				>
			{/each}
		</nav>
	{/if}
</div>
