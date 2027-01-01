<script lang="ts">
	import { hires } from '$lib/img';
	import { page } from '$app/state';
	import { titleOf } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';
	import { localDayKey, localHour, utcHour } from '$lib/time';
	import { onMount } from 'svelte';

	const data = $derived(page.data as any);

	const now = new Date();
	const utcToday = (now.getUTCDay() + 6) % 7;
	let selected = $state(utcToday);
	let picked = $state(false);
	let audio = $state<'all' | 'sub' | 'dub'>('all');
	// Server markup carries the stored wall clock, as the reference does; after
	// hydration the same slot shows the viewer's own zone.
	let hydrated = $state(false);
	// A week's edges cut differently in every zone, so the neighbouring payloads
	// supply the rows that belong to this week once the viewer's day boundaries
	// apply. The reference fills those cards the same way.
	let neighbours = $state<any[]>([]);

	const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
	const today = $derived(hydrated ? (new Date().getDay() + 6) % 7 : utcToday);

	const days = $derived.by(() => {
		const stored: any[] = data.schedule ?? [];
		if (!hydrated || stored.length === 0) return stored;
		const buckets = new Map(
			stored.map((d: any) => [d.date as string, { ...d, episodes: [] as any[] }])
		);
		const keys = [...buckets.keys()].sort();
		// One pass over this week and its neighbours: a row lands on the viewer's own
		// calendar day, and a row outside the week simply drops. The reference cuts
		// the week the same way, which is why its Monday can open at 12:01 AM.
		for (const source of [...stored, ...neighbours]) {
			for (const episode of source.episodes ?? []) {
				const bucket = buckets.get(localDayKey(episode.airing_at ?? episode.episode_date));
				if (bucket) bucket.episodes.push(episode);
			}
		}
		const stamp = (row: any) => Date.parse(row.airing_at ?? row.episode_date ?? 0);
		return [...buckets.values()].map((bucket) => ({
			...bucket,
			episodes: bucket.episodes.sort((a: any, b: any) => stamp(a) - stamp(b))
		}));
	});

	const day = $derived(days[selected]);
	const audioOf = (row: any) => row.audio ?? row.air_type ?? 'sub';
	const descText = (row: any) =>
		String(row.description ?? '')
			.replace(/<[^>]*>/g, ' ')
			.replace(/&nbsp;/g, ' ')
			.replace(/&amp;/g, '&')
			.replace(/&quot;/g, '"')
			.replace(/&#39;/g, "'")
			.replace(/\s+/g, ' ')
			.trim();
	/** A raw row only shows when that anime has no sub or dub release the same day. */
	const released = $derived(
		new Set(
			(day?.episodes ?? [])
				.filter((row: any) => audioOf(row) !== 'raw')
				.map((row: any) => row.anime_id)
		)
	);
	const filtered = $derived(
		(day?.episodes ?? []).filter((row: any) =>
			audio === 'all'
				? audioOf(row) !== 'raw' || !released.has(row.anime_id)
				: audioOf(row) === audio
		)
	);

	/**
	 * The feed carries one row per audio track, so a subbed-and-dubbed episode arrives
	 * twice a minute apart and the day drew it twice. One card per episode, carrying the
	 * tracks it airs in and the earliest of their times.
	 */
	const stampOf = (row: any) => Date.parse(row.airing_at ?? row.episode_date ?? 0);
	const rows = $derived.by(() => {
		const byEpisode = new Map<string, any>();
		for (const row of filtered) {
			const key = `${row.anime_id}:${row.episode_number}`;
			const kept = byEpisode.get(key);
			if (!kept) {
				byEpisode.set(key, { ...row, tracks: [audioOf(row)] });
				continue;
			}
			const track = audioOf(row);
			if (!kept.tracks.includes(track)) kept.tracks.push(track);
			if (stampOf(row) < stampOf(kept)) {
				kept.airing_at = row.airing_at;
				kept.episode_date = row.episode_date;
			}
		}
		return [...byEpisode.values()].sort((a, b) => stampOf(a) - stampOf(b));
	});
	const hasDub = (row: any) => (row.tracks ?? [audioOf(row)]).includes('dub');

	const dayNumber = (index: number) => {
		const stored = days[index]?.date as string | undefined;
		return stored ? Number(stored.slice(8, 10)) : index + 1;
	};

	onMount(() => {
		hydrated = true;
		if (!picked) selected = (new Date().getDay() + 6) % 7;
		for (const week of [-1, 1]) {
			fetch(`/api/v1/schedule?slim=1&week=${week}`)
				.then((res) => (res.ok ? res.json() : null))
				.then((body) => {
					if (body?.schedule) neighbours = [...neighbours, ...body.schedule];
				})
				.catch(() => {});
		}
	});

	const timeLabel = (row: any) => {
		const iso = row.airing_at ?? row.episode_date;
		if (!iso) return '--:--';
		return hydrated ? localHour(iso) : utcHour(iso);
	};

	const nextIndex = $derived(
		rows.reduce(
			(best: number, row: any, i: number) =>
				new Date(row.airing_at ?? row.episode_date ?? 0) > now && (best === -1 || i < best)
					? i
					: best,
			-1
		)
	);
</script>

<svelte:head>
	<title>Weekly Schedule - Re:ANIME</title>
</svelte:head>

<div class="schedule-page -mt-16 min-h-screen w-full">
	<div class="relative h-56 w-full overflow-visible pt-16 sm:h-64">
		<div class="sb-bleed-layer pointer-events-none absolute inset-0 -bottom-32 z-0 overflow-hidden">
			{#if rows[0]?.cover_image}
				<div
					class="hero-blur-layer c-slfsf absolute"
					style="background-image: url({hires(
						rows[0].cover_image.large ?? rows[0].cover_image.medium
					)}); opacity: 0.15;"
				></div>
			{/if}
			<div class="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
		</div>
		<div class="absolute inset-x-0 bottom-0 z-10 flex items-end justify-center px-4 pb-8">
			<div class="text-center">
				<h1
					class="animate-fade-in-up mb-2 text-4xl font-extrabold tracking-tight text-white drop-shadow-md md:text-5xl"
					style="animation-delay: 0ms;"
				>
					Weekly Schedule
				</h1>
				<p
					class="animate-fade-in-up text-sm font-medium text-gray-400"
					style="animation-delay: 80ms;"
				>
					Keep track of your favorite anime airing times
				</p>
			</div>
		</div>
	</div>

	<div class="px-4 py-8 md:py-12">
		<div
			class="tabs-container c-slfsf animate-fade-in-up no-scrollbar -mx-4 -mt-4 mb-6 flex items-center justify-start gap-2 overflow-x-auto pt-4 pr-4 pb-4 pl-[12px] md:justify-center md:px-4"
			style="animation-delay: 160ms;"
			role="tablist"
		>
			{#each labels as label, i}
				<button
					class="tab-btn c-slfsf {i === selected ? 'is-active' : ''}"
					role="tab"
					aria-selected={i === selected}
					aria-label="{label} {dayNumber(i)}, {days[i]?.date ?? ''}"
					onclick={() => {
						picked = true;
						selected = i;
					}}
				>
					{#if i === today}<span class="tab-today c-slfsf" aria-hidden="true"></span>{/if}
					<span class="tab-day c-slfsf">{label}</span>
					<span class="tab-date c-slfsf">{dayNumber(i)}</span>
				</button>
			{/each}
		</div>

		<div
			class="mb-12 flex items-center justify-center gap-1 text-sm font-medium"
			role="group"
			aria-label="Show releases"
		>
			{#each ['all', 'sub', 'dub'] as name}
				<button
					class="rounded px-2 py-0.5 capitalize transition-colors {audio === name
						? 'text-primary'
						: 'text-gray-400 hover:text-white'}"
					aria-pressed={audio === name}
					onclick={() => (audio = name as any)}>{name}</button
				>
			{/each}
		</div>

		<h2 class="sr-only">Releases on {day?.date ?? ''}</h2>

		<div
			class="timeline-container animate-fade-in relative mx-auto w-full max-w-7xl md:px-10"
			style="animation-delay: 100ms;"
		>
			<div class="relative flex flex-col gap-12 pb-20 overflow-x-clip">
				<div
					class="timeline-line absolute top-4 bottom-0 left-[28px] z-0 w-[1px] bg-white/[0.08] md:left-[50%] md:-translate-x-1/2"
				></div>

				{#each rows as row, i (row.anime_id + '-' + row.episode_number)}
					{@const right = i % 2 === 0}
					{@const delayed = row.airing_status === 'delayed-air' || row.airing_status === 'delayed'}
					{@const aired = !delayed && new Date(row.airing_at ?? row.episode_date ?? 0) < now}
					<div
						class="animate-fade-in-up relative z-10 mt-10 w-full {i === 0 ? 'md:mt-2' : 'md:mt-0'}"
						style="animation-delay: {i * 60}ms;"
					>
						<div
							class="absolute top-[34px] left-[20px] z-20 flex flex-col items-center md:top-1/2 md:left-[50%] md:-translate-x-1/2 md:-translate-y-1/2"
						>
							{#if i === nextIndex}
								<div
									class="absolute bottom-full left-1/2 z-30 mb-1 hidden -translate-x-1/2 md:block"
								>
									<div class="next-badge c-slfsf">Airing Next</div>
									<div class="next-badge-stem c-slfsf"></div>
								</div>
							{/if}
							<div class="relative z-10 py-1">
								<div class="node c-slfsf {i === nextIndex ? 'node-next' : ''}">
									<span class="node-core c-slfsf"></span>
								</div>
							</div>
						</div>

						<div
							class="timeline-item c-15rkmn1 {right ? 'align-right' : 'align-left'} {delayed
								? 'is-delayed'
								: aired
									? 'is-aired'
									: ''} {i === nextIndex ? 'is-airing-next' : ''}"
						>
							<div class="time-section c-15rkmn1">
								<div class="time-desktop c-15rkmn1 {right ? 'text-start' : 'text-end'}">
									<span class="time-value c-15rkmn1">{timeLabel(row)}</span>
									<div class="flex items-center gap-1.5 {right ? 'justify-start' : 'justify-end'}">
										<span class="time-episode c-15rkmn1">
											Episode {row.episode_number}
											{#if row.episodes_total}&nbsp;of {row.episodes_total}{/if}
										</span>
										{#if hasDub(row)}<span class="dub-badge c-15rkmn1">Dub</span>{/if}
										{#if delayed}<span class="delayed-badge-pill c-15rkmn1">Delayed</span>{/if}
									</div>
								</div>
								<div class="time-mobile c-15rkmn1">
									<span class="time-value-mobile c-15rkmn1">{timeLabel(row)}</span>
									<span class="time-episode-pill c-15rkmn1">
										EP {row.episode_number}{#if row.episodes_total}/{row.episodes_total}{/if}
									</span>
									{#if hasDub(row)}<span class="dub-badge c-15rkmn1">Dub</span>{/if}
									{#if delayed}<span class="delayed-badge-pill-mobile c-15rkmn1">Delayed</span>{/if}
								</div>
							</div>

							<div class="card-section c-15rkmn1">
								<a href="/anime/{row.anime_id}" class="card-link c-15rkmn1">
									<span class="card-arc c-15rkmn1" aria-hidden="true"></span>
									<span class="card-dots c-15rkmn1" aria-hidden="true"></span>
									<div class="card-inner c-15rkmn1">
										<div class="thumbnail-wrap c-15rkmn1">
											<img
												src={row.cover_image?.large ?? row.cover_image?.medium ?? ''}
												alt={titleOf(row, ui.romajiTitles)}
												class="thumbnail-img c-15rkmn1 loaded"
												loading="eager"
											/>
										</div>
										<div class="card-details c-15rkmn1">
											<h3 class="card-title c-15rkmn1" data-anime-title>
												{titleOf(row, ui.romajiTitles)}
											</h3>
											<div class="card-description c-15rkmn1">
												{row.description ? descText(row) : 'No description available'}
											</div>
											<div class="genres-wrap c-15rkmn1">
												{#each (row.genres ?? []).slice(0, 3) as genre}
													<span class="genre-tag c-15rkmn1" role="button" tabindex="0">{genre}</span
													>
												{/each}
											</div>
											<div class="status-mobile c-15rkmn1">
												<span
													>{delayed
														? 'Delayed'
														: i === nextIndex
															? 'Airing Next'
															: aired
																? 'Aired'
																: 'Upcoming'}</span
												>
											</div>
										</div>
									</div>
								</a>
							</div>
						</div>
					</div>
				{:else}
					<p class="py-16 text-center text-sm text-zinc-500">Nothing airing that day.</p>
				{/each}
			</div>
		</div>
	</div>
</div>

<style>
	/* The md:left-[50%] utility never reached the built stylesheet, so the line
   stayed at its 28px mobile offset on desktop and the timeline read as a left
   border instead of the centre rule the schedule is built around. */
	@media (min-width: 768px) {
		:global(.timeline-line) {
			left: 50% !important;
			transform: translateX(-50%) !important;
		}
	}
	/* The scoped timeline leaves `.align-right` on `flex-direction: row-reverse` at
   every width, so on phones the right-hand cards start past the left rail and
   run off the viewport. Stack them under a full-width card. */
	@media (max-width: 767px) {
		.timeline-item.align-right {
			flex-direction: column !important;
			align-items: stretch !important;
		}
	}
</style>
