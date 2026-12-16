<script lang="ts">
	import { page } from '$app/state';
	import Player from '$lib/components/Player.svelte';
	import CommentsSection from '$lib/components/CommentsSection.svelte';
	import { titleOf, post } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const anime = $derived(data.anime);
	const title = $derived(anime ? titleOf(anime, ui.romajiTitles) : '');
	const episodes = $derived(data.episodes ?? []);

	const epNumber = $derived(Number(data.ep) || 1);
	const episode = $derived(episodes.find((e: any) => e.number === epNumber) ?? episodes[0]);
	const server = $derived(data.server);
	const lang = $derived(data.lang);

	let theatre = $state(false);
	let autoplay = $state(true);
	let saved = 0;

	// The demo playback source is a public HLS test stream, not the original's
	// provider URL: we do not relay their media.
	const STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

	const servers = $derived((data.servers ?? []).map((s: any) => (typeof s === 'string' ? s : s.label)));

	const link = (nextEp: number, extra: Record<string, string> = {}) => {
		const q = new URLSearchParams({ ep: String(nextEp), lang, server, ...extra });
		return `/watch/${anime.anime_id}?${q.toString()}`;
	};

	const prev = $derived(epNumber > 1 ? epNumber - 1 : null);
	const next = $derived(epNumber < episodes.length ? epNumber + 1 : null);

	async function save(time: number, duration: number, pct: number) {
		if (!anime || Math.abs(time - saved) < 15) return;
		saved = time;
		await post('/api/v1/watch/progress', {
			animeId: anime.anime_id,
			episodeId: epNumber,
			language: lang,
			server,
			currentTime: time,
			duration,
			progress: pct
		}).catch(() => {});
	}
</script>

<svelte:head>
	<title>Watch {title} Episode {epNumber} Online Free | Re:ANIME</title>
	<meta name="description" content="Watch {title} episode {epNumber} online in HD, subbed and dubbed, on Re:ANIME." />
	<meta property="og:type" content="video.episode" />
</svelte:head>

{#if anime}
	<h1 class="sr-only">Watch {title} Episode {epNumber}</h1>

	<div class="px-2 pt-16 lg:px-4 xl:px-8">
		<div class="mx-auto flex max-w-[1600px] flex-col gap-4 xl:flex-row xl:items-start">
			<aside class="hidden w-[240px] shrink-0 xl:block">
				<div class="relative overflow-hidden rounded-xl border border-white/5 bg-card-background p-4">
					<div class="absolute inset-x-0 top-0 h-[280px] scale-110 bg-cover bg-center opacity-40 blur-[16px]" style="background-image:url({anime.banner_image || anime.cover_image.large})"></div>
					<div class="absolute inset-0 bg-gradient-to-b from-card-background/30 via-card-background/95 to-card-background"></div>
					<div class="relative">
						<div class="mx-auto aspect-[2/3] w-full max-w-[170px] overflow-hidden rounded-lg border border-white/10 shadow-2xl">
							<img src={anime.cover_image.large} alt={title} class="h-full w-full object-cover" />
						</div>
						<h2 class="mt-3 text-center text-base leading-tight font-bold text-white">{title}</h2>

						<div class="mt-3 flex flex-wrap justify-center gap-1.5 border-b border-white/5 pb-3">
							{#each (anime.genres ?? []).slice(0, 3) as genre}
								<a href="/search?genre={genre}" class="rounded border border-white/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-zinc-400 uppercase hover:text-white">{genre}</a>
							{/each}
						</div>

						<dl class="mt-3 space-y-1.5 text-[12px]">
							{#each [['Format', anime.format], ['Episodes', anime.episodes], ['Status', anime.status.replaceAll('_', ' ').toLowerCase()], ['Score', `${(anime.average_score / 10).toFixed(1)}/10`]] as [label, value]}
								<div class="flex justify-between gap-2">
									<dt class="text-zinc-500">{label}</dt>
									<dd class="text-zinc-300 capitalize">{value ?? '—'}</dd>
								</div>
							{/each}
						</dl>

						<a href="/anime/{anime.anime_id}" class="mt-4 flex items-center justify-center rounded-lg border border-white/10 py-1.5 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/25 hover:text-white">
							Anime details
						</a>
					</div>
				</div>
			</aside>

			<div class="min-w-0 flex-1">
				<Player
					src={STREAM}
					poster={anime.banner_image || anime.cover_image.large}
					title="{title} episode {epNumber}"
					onprogress={save}
					onended={() => {
						if (autoplay && next) location.href = link(next);
					}}
				/>

				<div class="mt-3 flex flex-wrap items-center gap-3">
					<div class="min-w-0 flex-1">
						<h2 class="line-clamp-1 text-base font-bold text-white sm:text-lg">{title}</h2>
						<p class="text-xs text-zinc-500">Episode {epNumber}{episode?.title ? ` · ${episode.title}` : ''}</p>
					</div>

					<div class="flex items-center gap-2">
						<label class="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
							<input type="checkbox" bind:checked={autoplay} class="size-3.5 accent-primary" />
							Autoplay
						</label>
						<button
							class="rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
							onclick={() => (theatre = !theatre)}
						>
							{theatre ? 'Exit theatre' : 'Theatre'}
						</button>
					</div>
				</div>

				<div class="mt-3 flex flex-wrap items-center gap-2">
					<span class="text-[11px] font-bold tracking-widest text-zinc-500 uppercase">Server</span>
					{#each servers as name}
						<a
							href={link(epNumber, { server: name })}
							class="rounded border px-2 py-1 text-[11px] font-bold transition-colors {name === server
								? 'border-primary bg-primary/15 text-primary'
								: 'border-white/10 text-zinc-400 hover:border-white/30 hover:text-white'}">{name}</a
						>
					{/each}
					<span class="ml-3 text-[11px] font-bold tracking-widest text-zinc-500 uppercase">Audio</span>
					{#each ['sub', 'dub'] as name}
						<a
							href={link(epNumber, { lang: name })}
							class="rounded border px-2 py-1 text-[11px] font-bold uppercase transition-colors {name === lang
								? 'border-primary bg-primary/15 text-primary'
								: 'border-white/10 text-zinc-400 hover:border-white/30 hover:text-white'}">{name}</a
						>
					{/each}
				</div>

				<div class="mt-4 flex items-center justify-between gap-3">
					{#if prev}
						<a href={link(prev)} class="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/30 hover:text-white">← Episode {prev}</a>
					{:else}<span></span>{/if}
					{#if next}
						<a href={link(next)} class="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black transition hover:brightness-110">Episode {next} →</a>
					{/if}
				</div>

				<section class="mt-6 rounded-xl border border-white/5 bg-white/[0.02] p-3">
					<div class="mb-2 flex items-center justify-between px-1">
						<h2 class="flex items-center gap-2 text-sm font-bold text-white">
							<span class="h-4 w-1 rounded-full bg-primary"></span> Episodes
						</h2>
						<span class="text-[11px] text-zinc-500">{episodes.length} episodes</span>
					</div>
					<div class="max-h-[260px] overflow-y-auto pr-1">
						<div class="grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
							{#each episodes as ep (ep.episode_id)}
								<a
									href={link(ep.number)}
									class="flex items-center justify-center rounded py-2 text-xs font-semibold transition-colors {ep.number === epNumber
										? 'bg-primary text-black'
										: 'bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white'}">{ep.number}</a
								>
							{/each}
						</div>
					</div>
				</section>

				<div class="mt-6">
					<CommentsSection targetType="episode" targetId="{anime.anime_id}" title="Episode comments" />
				</div>
			</div>
		</div>
	</div>
{/if}
