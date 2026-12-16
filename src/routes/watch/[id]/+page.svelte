<script lang="ts">
	import { page } from '$app/state';
	import Player from '$lib/components/Player.svelte';
	import CommentsSection from '$lib/components/CommentsSection.svelte';
	import { titleOf, post } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const anime = $derived(data.anime);
	const title = $derived(anime ? titleOf(anime, ui.romajiTitles) : 'Unknown Title');
	const episodes = $derived<any[]>(data.episodes ?? []);
	const epNumber = $derived(Number(data.ep) || 1);
	const episode = $derived(episodes.find((e: any) => e.number === epNumber) ?? episodes[0]);
	const server = $derived(data.server);
	const lang = $derived(data.lang);

	let query = $state('');
	let gridView = $state(true);
	let shields = $state(false);
	let theatre = $state(false);
	let autoplay = $state(true);

	const STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

	const filtered = $derived(
		episodes.filter((e: any) => !query.trim() || String(e.number).includes(query.trim()))
	);

	const link = (nextEp: number, extra: Record<string, string> = {}) => {
		const q = new URLSearchParams({ ep: String(nextEp), lang, server, ...extra });
		return `/watch/${data.slug ?? anime?.anime_id}?${q.toString()}`;
	};

	let saved = 0;
	async function save(t: number, duration: number, pct: number) {
		if (!anime || Math.abs(t - saved) < 15) return;
		saved = t;
		await post('/api/v1/watch/progress', {
			animeId: anime.anime_id,
			episodeId: epNumber,
			language: lang,
			server,
			currentTime: t,
			duration,
			progress: pct
		}).catch(() => {});
	}
</script>

<svelte:head>
	<title>Watch {title} Episode {epNumber} Online Free | Re:ANIME</title>
	<meta name="description" content="Watch {title} episode {epNumber} online in HD, subbed and dubbed, on Re:ANIME." />
</svelte:head>

<div class="min-h-screen bg-[#06070a] pt-16 pb-10 text-white">
	<div class="mx-auto flex max-w-[1920px] gap-5 px-2 pt-2 lg:px-6">
		<div class={theatre ? 'min-w-0 flex-1' : 'min-w-0 flex-1 xl:max-w-[63%]'}>
			<nav class="mb-2 flex items-center gap-2 px-1 text-[12px] text-zinc-500" aria-label="Breadcrumb">
				<a href="/" class="transition-colors hover:text-white">Home</a>
				<span class="text-zinc-700">&gt;</span>
				<a href={anime ? `/anime/${anime.anime_id}` : '#'} class="truncate transition-colors hover:text-white">{title}</a>
				<span class="text-zinc-700">&gt;</span>
				<span class="shrink-0 font-semibold text-primary">Episode {epNumber}</span>
			</nav>

			{#if anime}
				<div class="overflow-hidden rounded-lg bg-black">
					<Player
						src={STREAM}
						poster={anime.banner_image || anime.cover_image.large}
						title="{title} episode {epNumber}"
						onprogress={save}
						onended={() => {
							if (autoplay && epNumber < episodes.length) location.href = link(epNumber + 1);
						}}
					/>
				</div>
			{:else}
				<div class="grid aspect-video w-full place-items-center rounded-lg border border-white/[0.06] bg-[#0c0d10]">
					<div class="text-center">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" class="mx-auto size-12 text-zinc-600" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m5.6 5.6 12.8 12.8"></path></svg>
						<p class="mt-4 text-sm font-semibold text-zinc-300">No streaming servers available</p>
						<p class="mt-1 text-xs text-zinc-500">This episode doesn't have any sources yet</p>
					</div>
				</div>
			{/if}

			<a
				href="/support"
				class="mt-4 flex items-center gap-2.5 rounded-lg bg-[#2a4008] px-3.5 py-2.5 text-[13px] font-medium text-zinc-100 transition-colors hover:bg-[#33500a]"
			>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4 shrink-0 text-primary" aria-hidden="true"><path d="M4 4h13l3 3v13H4z"></path><path d="M8 9h8M8 13h8M8 17h5"></path></svg>
				If episode is not working, please report it, and we will fix it as soon as possible.
			</a>

			<div class="mt-3 flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
				<span class="flex items-center gap-1.5 rounded bg-white/[0.04] px-2 py-1 text-[10px] font-black tracking-wider text-zinc-300 uppercase">
					<span class="size-1.5 rounded-full bg-primary"></span>
					1 watching
				</span>
				<div class="flex items-center gap-3 text-zinc-400">
					{#each [
						{ icon: 'M2 6h20v12H2zM2 12h20', label: 'Theatre mode' },
						{ icon: 'M4 4h16v16H4zM9 9h6v6H9z', label: 'Lights' },
						{ icon: 'M16 21v-2a4 4 0 0 0-8 0v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8', label: 'Watch2Gether' },
						{ icon: 'm6 4 12 8-12 8z', label: 'Autoplay' },
						{ icon: 'm6 4 12 8-12 8zM18 4v16', label: 'Next episode' },
						{ icon: 'M12 2v20M2 12h20', label: 'Random' },
						{ icon: 'M6 3h12v18l-6-4-6 4z', label: 'Watchlist' },
						{ icon: 'M4 4h16v12H4zM8 20h8', label: 'Report' }
					] as action}
						<button
							class="transition-colors hover:text-primary"
							title={action.label}
							aria-label={action.label}
							onclick={() => {
								if (action.label === 'Theatre mode') theatre = !theatre;
								else if (action.label === 'Autoplay') autoplay = !autoplay;
								else if (action.label === 'Next episode' && epNumber < episodes.length) location.href = link(epNumber + 1);
								else toasts.push(action.label, 'Not available in this build.', 'error');
							}}
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-[18px]" aria-hidden="true"><path d={action.icon} /></svg>
						</button>
					{/each}
				</div>
			</div>

			<div class="mt-3 flex flex-wrap items-center gap-2">
				{#each (data.servers ?? []) as s}
					<a
						href={link(epNumber, { server: s.label ?? s })}
						class="rounded border px-2 py-1 text-[11px] font-bold transition-colors {s.label === server
							? 'border-primary bg-primary/15 text-primary'
							: 'border-white/10 text-zinc-400 hover:border-white/30 hover:text-white'}">{s.label ?? s}</a
					>
				{/each}
				{#each ['sub', 'dub'] as audio}
					<a
						href={link(epNumber, { lang: audio })}
						class="rounded border px-2 py-1 text-[11px] font-bold uppercase transition-colors {audio === lang
							? 'border-primary bg-primary/15 text-primary'
							: 'border-white/10 text-zinc-400 hover:border-white/30 hover:text-white'}">{audio}</a
					>
				{/each}
			</div>

			<div class="mt-6">
				<CommentsSection targetType="episode" targetId={String(anime?.anime_id ?? data.ep)} title="Comments" />
			</div>
		</div>

		{#if !theatre}
			<aside class="hidden w-[370px] shrink-0 flex-col xl:flex">
				<div class="flex items-center justify-between px-1">
					<h2 class="text-xl font-bold text-white">Episodes</h2>
					<div class="flex items-center gap-2">
						<button class="text-zinc-400 transition-colors hover:text-white" aria-label="Toggle episode view" onclick={() => (gridView = !gridView)}>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><path d="M12 3v18M3 12h18"></path><rect x="3" y="3" width="18" height="18" rx="2"></rect></svg>
						</button>
						<button
							class="transition-colors {shields ? 'text-primary' : 'text-zinc-400 hover:text-white'}"
							aria-label="Toggle spoiler shield"
							title="Enable spoiler shield"
							onclick={() => (shields = !shields)}
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg>
						</button>
					</div>
				</div>

				<div class="relative mt-2.5 w-full">
					<input
						bind:value={query}
						placeholder="Search episodes..."
						aria-label="Search episodes"
						class="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 pr-10 text-xs font-medium text-white outline-none placeholder:text-zinc-400 focus:border-primary/50 focus:bg-white/[0.06] focus:ring-2 focus:ring-primary/20"
					/>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true"><path d="m21 21-6-6M17 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0"></path></svg>
				</div>

				<div class="no-scrollbar mt-2.5 max-h-[26rem] overflow-y-auto">
					{#if gridView}
						<div class="grid grid-cols-5 gap-1.5">
							{#each filtered as ep (ep.episode_id)}
								<a
									href={link(ep.number)}
									class="grid h-9 place-items-center rounded text-xs font-semibold transition-colors {ep.number === epNumber
										? 'bg-primary text-black'
										: 'bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white'}">{ep.number}</a
								>
							{/each}
						</div>
					{:else}
						<ul class="space-y-1">
							{#each filtered as ep (ep.episode_id)}
								<li>
									<a
										href={link(ep.number)}
										class="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors {ep.number === epNumber
											? 'bg-primary/15 text-primary'
											: 'text-zinc-300 hover:bg-white/5'}"><span class="w-6 shrink-0 font-bold">{ep.number}</span>{shields ? '••••••' : (ep.title ?? `Episode ${ep.number}`)}</a
									>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</aside>
		{/if}
	</div>
</div>
