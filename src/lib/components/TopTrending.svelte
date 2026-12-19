<script lang="ts">
	import { tmdb } from '$lib/img';
	import { titleOf, type AnimeCardData } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';
	import { post, get } from '$lib/api';

	let { initial = [] }: { initial?: any[] } = $props();

	const tabs = ['Day', 'Week', 'Month'] as const;
	let tab = $state<(typeof tabs)[number]>('Day');
	let rows = $state<any[]>(initial);
	let loading = $state(false);

	// The accent each row glows in is taken from the show's first genre, so a
	// panel of ten rows is not one flat colour.
	const ACCENTS: Record<string, string> = {
		Action: '#e49335',
		Adventure: '#e49335',
		Comedy: '#8b5cf6',
		Drama: '#38bdf8',
		Fantasy: '#a78bfa',
		Horror: '#ef4444',
		Mahou: '#f472b6',
		Mecha: '#22d3ee',
		Music: '#f59e0b',
		Mystery: '#6366f1',
		Psychological: '#818cf8',
		Romance: '#fb7185',
		'Sci-Fi': '#2dd4bf',
		'Slice of Life': '#4ade80',
		Sports: '#facc15',
		Supernatural: '#c084fc',
		Thriller: '#f87171'
	};
	const accent = (row: any) => row.cover_image?.color || ACCENTS[row.genres?.[0]] || '#e49335';
	const totalEps = (row: any) => Number(row.episodes) || 0;
	const subEps = (row: any) => Number(row.subbed) || 0;
	const dubEps = (row: any) => Number(row.dubbed) || 0;

	async function pick(next: (typeof tabs)[number]) {
		if (next === tab) return;
		tab = next;
		loading = true;
		try {
			const period = next.toLowerCase();
			const res = await get<{ data: any[] }>(`/api/v1/top/anime?period=${period}&limit=10`);
			rows = res.data;
		} finally {
			loading = false;
		}
	}
</script>

<div class="hud-panel min-h-[500px] c-1asbupe">
	<span class="hud-corner hud-corner-tl c-1asbupe" aria-hidden="true"></span>
	<span class="hud-corner hud-corner-br c-1asbupe" aria-hidden="true"></span>
	<span class="hud-vents c-1asbupe" aria-hidden="true"></span>

	<div class="relative z-[1]">
		<div class="w-full">
			<div class="top-head c-nwnyka">
				<h2 class="pb-3 text-xl font-bold tracking-tight text-white/90">Top Trending</h2>
				<div class="flex">
					{#each tabs as name}
						<button
							class="top-tab c-nwnyka {name === tab ? 'is-active' : ''}"
							onclick={() => pick(name)}
							aria-pressed={name === tab}
						>
							{name}
						</button>
					{/each}
				</div>
			</div>

			<div class="space-y-3 {loading ? 'opacity-50' : ''}">
				{#each rows as row, i (row.anime_id)}
					<div>
						<a
							href="/anime/{row.anime_id}"
							class="group relative h-[100px] w-full overflow-hidden rounded-xl border border-white/5 bg-[#0a0a0a] text-left transition duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:translate-x-2 hover:-translate-y-0.5 hover:border-white/20 block"
							style="--hover-color: {accent(row)};"
						>
							<div
								class="absolute inset-0 z-0 opacity-0 transition-opacity duration-[800ms] group-hover:opacity-100"
								style="box-shadow: inset 40px 0 80px -40px var(--hover-color);"
							></div>
							{#if row.banner_image}
								<img
									alt=""
									loading="lazy"
									decoding="async"
									class="fx-faint-img absolute inset-0 z-0 h-full w-full object-cover opacity-20 mix-blend-screen grayscale-[0.8] transition duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:opacity-70 group-hover:grayscale-0"
									src={tmdb(row.banner_image, 'w300')}
								/>
							{/if}
							<div
								class="absolute inset-0 z-0 bg-gradient-to-r from-[#0a0a0a] via-[#0a0a0a]/90 to-transparent"
							></div>
							<div
								class="absolute inset-0 z-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-transparent"
							></div>
							<div
								class="absolute top-0 bottom-0 left-0 z-10 w-1.5 bg-[var(--hover-color)] opacity-0 shadow-[0_0_20px_var(--hover-color)] transition duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:opacity-100"
							></div>

							<div class="relative z-10 flex h-full items-center px-4">
								<div class="relative flex w-12 shrink-0 items-center justify-center">
									<span
										class="absolute top-1/2 -left-3 -translate-y-1/2 text-[80px] leading-none font-black italic opacity-10 transition duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-hover:-translate-y-1/2 group-hover:scale-[1.15] group-hover:opacity-30"
										style="color: transparent; -webkit-text-stroke: 2px var(--hover-color);"
										>{i + 1}</span
									>
									<span
										class="relative z-10 text-3xl font-black text-white italic drop-shadow-md transition duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-hover:scale-[1.15] group-hover:text-[var(--hover-color)]"
										>{i + 1}</span
									>
								</div>
								<div class="ml-5 flex min-w-0 flex-1 flex-col justify-center gap-1.5">
									<h3
										class="line-clamp-1 text-[15px] font-bold text-white/90 drop-shadow-sm transition-colors duration-300 group-hover:text-white"
									>
										{titleOf(row, ui.romajiTitles)}
									</h3>
									<div class="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
										<span
											class="flex items-center gap-1 text-[#FFD700] drop-shadow-[0_0_8px_rgba(255,215,0,0.3)]"
										>
											<svg class="h-3 w-3 fill-current" viewBox="0 0 20 20"
												><path
													d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
												></path></svg
											>
											{(row.average_score / 10).toFixed(1)}
										</span>
										{#if row.format}
											<span class="text-white/50 transition-colors group-hover:text-white/70"
												>{row.format}</span
											>
										{/if}
										<div
											class="flex items-center gap-1.5 rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-white/70 backdrop-blur-sm transition-colors group-hover:bg-white/10 group-hover:text-white"
										>
											{#if subEps(row)}
												<span class="flex items-center gap-1" title="Subtitled episodes">
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														stroke-linecap="round"
														stroke-linejoin="round"
														aria-hidden="true"
														class="size-3 text-zinc-400 transition-colors group-hover:text-zinc-300"
														><use href="#pr-icon-subtitles"></use></svg
													>
													<span>{subEps(row)}</span>
												</span>
											{/if}
											{#if dubEps(row)}
												<span class="text-white/20 transition-colors group-hover:text-white/40"
													>/</span
												>
												<span class="flex items-center gap-1" title="Dubbed episodes">
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														stroke-linecap="round"
														stroke-linejoin="round"
														aria-hidden="true"
														class="size-3 text-zinc-400 transition-colors group-hover:text-zinc-300"
														><use href="#pr-icon-mic"></use></svg
													>
													<span>{dubEps(row)}</span>
												</span>
												{#if subEps(row) || dubEps(row)}{/if}
												<span class="text-white/20 transition-colors group-hover:text-white/40"
													>/</span
												>
											{/if}
											<span class="flex items-center gap-1" title="Total episodes">
												<svg
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round"
													aria-hidden="true"
													class="size-3 text-zinc-400 transition-colors group-hover:text-zinc-300"
													><use href="#pr-icon-list-video"></use></svg
												>
												<span>{totalEps(row) || '?'}</span>
											</span>
										</div>
									</div>
								</div>
							</div></a
						>
					</div>
				{/each}
			</div>
		</div>
	</div>
</div>
