<script lang="ts">
	import { page } from '$app/state';
	import RankedName from '$lib/components/RankedName.svelte';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import { V1_TITLES } from '$lib/v1-titles';
	import DonatorBadge from '$lib/components/DonatorBadge.svelte';
	import TitleIcon from '$lib/components/TitleIcon.svelte';
	import { rankColor } from '$lib/rank';
	import { decorUrl } from '$lib/decor';
	import Avatar from '$lib/components/Avatar.svelte';
	import ShareDialog from '$lib/components/ShareDialog.svelte';
	import RangeSelect from '$lib/components/RangeSelect.svelte';
	import LimitSelect from '$lib/components/LimitSelect.svelte';
	import '$lib/vendor/leaderboard.css';
	import '$lib/vendor/ranked-name.css';
	import '$lib/vendor/reanime-plates.css';
	import '$lib/vendor/titles.css';
	import '$lib/vendor/AvatarFrame.BkaCuedQ.css';

	interface Name {
		name: string;
		rn_class?: string;
		rn_color?: string;
		rn_delay?: string;
	}

	const data = page.data as any;

	/** Range options are the ones the site ships: day / week / month. */
	const RANGES = [
		{ id: 'completed', label: 'Most Completed' },
		{ id: 'shards', label: 'Most Shards' }
	] as const;
	let range = $state<(typeof RANGES)[number]['id']>('completed');
	let rangeOpen = $state(false);
	let limit = $state<3 | 10 | 25>(10);
	let rankings = $state<any>(data.rankings ?? {});
	const rangeLabel = $derived(RANGES.find((r) => r.id === range)?.label ?? 'Most Completed');

	async function load() {
		const res = await fetch(`/api/v1/leaderboard?period=${range}&limit=${limit}`).catch(() => null);
		if (res?.ok) rankings = await res.json();
	}

	async function setRange(id: (typeof RANGES)[number]['id']) {
		range = id;
		rangeOpen = false;
		await load();
	}

	async function setLimit(id: 3 | 10 | 25) {
		limit = id;
		await load();
	}

	type Vote = 0 | 1 | -1;
	interface CommentVote {
		id: string;
		likes: string;
		dislikes: string;
		user_vote?: Vote;
	}

	/** The server owns both counters. A signed-out tap is refused, and the counts
	 *  stay exactly where they were — the reference does not bump them either. */
	async function vote(c: CommentVote, want: 1 | -1) {
		if (!c.id) return;
		const prev = c.user_vote ?? 0;
		const next: Vote = prev === want ? 0 : want;
		const res = await fetch(`/api/v1/community/comments/${c.id}/vote`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ direction: next })
		}).catch(() => null);
		if (!res?.ok) return;
		const saved = await res.json().catch(() => null);
		if (!saved?.success) return;
		c.likes = String(Math.max(0, Number(saved.likes)));
		c.dislikes = String(Math.max(0, Number(saved.dislikes)));
		c.user_vote = saved.user_vote ?? 0;
		rankings = { ...rankings };
	}

	const rank = $derived(rankings);
	type Podium = Name & {
		order: number;
		rank: number;
		xp: string;
		avatar: string;
		frame?: string;
		level?: number;
		titleSeen?: string;
		title2?: string;
		profileEffect?: string;
		role?: string;
		donator?: boolean;
	};
	type Contender = Name & {
		rank: number;
		xp: string;
		lvl: string;
		level?: number;
		href: string;
		avatar: string;
		frame?: string;
		titleSeen?: string;
		title2?: string;
		profileEffect?: string;
		role?: string;
		donator?: boolean;
	};
	const podium = $derived<Podium[]>(rank.podium ?? []);
	const contenders = $derived<Contender[]>(rank.contenders ?? []);
	const comments = $derived(rank.top_comments ?? []);
	const topAnime = $derived(rank.top_anime ?? []);

	const commentsGap = $derived((175.5 / Math.max(1, comments.length - 1)).toFixed(1));

	// DOM stays in true rank order (1, 2, 3) for screen readers and find-in-page;
	// the sm:order-* classes below only place #1 in the centre visually.
	const podiumOrder = [1, 2, 3];
	const podiumVisualOrder: Record<number, string> = { 1: 'sm:order-2', 2: 'sm:order-1', 3: 'sm:order-3' };
	const tone: Record<number, { border: string; bg: string; shadow: string; text: string }> = {
		1: {
			border: 'border-yellow-500',
			bg: 'to-yellow-900/30',
			shadow: 'shadow-[0_0_20px_rgba(234,179,8,0.2)] md:shadow-[0_0_50px_rgba(234,179,8,0.2)]',
			text: 'text-yellow-500'
		},
		2: {
			border: 'border-slate-300',
			bg: 'to-slate-700/30',
			shadow:
				'shadow-[0_0_10px_rgba(148,163,184,0.15)] md:shadow-[0_0_30px_rgba(148,163,184,0.15)]',
			text: 'text-slate-200'
		},
		3: {
			border: 'border-amber-700',
			bg: 'to-amber-900/30',
			shadow: 'shadow-[0_0_10px_rgba(180,83,9,0.15)] md:shadow-[0_0_30px_rgba(180,83,9,0.15)]',
			text: 'text-amber-500'
		}
	};
	const wrapScale: Record<number, string> = {
		1: 'order-2 scale-105 md:scale-110 z-30',
		2: 'order-1 scale-[0.90] md:scale-[0.95] z-20',
		3: 'order-3 scale-[0.75] md:scale-[0.80] z-10'
	};
	const avatarBorder: Record<number, string> = {
		1: 'border-yellow-500 shadow-[0_0_10px_rgba(234,179,8,0.5)] md:shadow-[0_0_30px_rgba(234,179,8,0.4)]',
		2: 'border-slate-300 shadow-[0_0_5px_rgba(148,163,184,0.4)] md:shadow-[0_0_20px_rgba(148,163,184,0.3)]',
		3: 'border-amber-700 shadow-[0_0_5px_rgba(180,83,9,0.4)] md:shadow-[0_0_20px_rgba(180,83,9,0.3)]'
	};

	// Below xl the three columns become a carousel; the arrows step through it.
	let panel = $state(1);
	let shareOpen = $state(false);
	let showAllComments = $state(false);
	let showAllAnime = $state(false);

	function invite() {
		shareOpen = true;
	}

	const visibleComments = $derived(showAllComments ? comments : comments.slice(0, 4));
	const visibleAnime = $derived(showAllAnime ? topAnime : topAnime.slice(0, 5));

	/** View and save counts use the site's 1.9M / 21.1k shorthand. */
	function short(value: unknown) {
		const n = Number(value);
		if (!Number.isFinite(n) || n <= 0) return '0';
		if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
		if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
		if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
		return String(n);
	}

	function compact(xp: string) {
		const n = Number(String(xp).replace(/,/g, ''));
		if (!n) return xp;
		return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
	}
</script>

<svelte:head>
	<title>Leaderboard | ReAnime</title>
	<meta
		name="description"
		content="The global ranking: the most active ReAnime members by XP, the top anime this week and the most liked comments."
	/>
</svelte:head>

<div class="min-h-screen bg-black text-white pt-20 pb-32 font-sans overflow-x-hidden relative">
	<div class="fixed inset-0 pointer-events-none z-0">
		<div
			class="absolute inset-0 bg-[radial-gradient(120%_75%_at_50%_0%,#15151a_0%,#0a0a0c_45%,#000_100%)]"
		></div>
		<div
			class="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] opacity-[0.07] mix-blend-screen"
		></div>
	</div>
	<div
		class="fixed inset-0 flex items-center justify-center pointer-events-none z-0 opacity-[0.03] overflow-hidden"
	>
		<p
			aria-hidden="true"
			class="text-[5.5rem] sm:text-[10rem] md:text-[15rem] font-black italic tracking-tighter uppercase whitespace-normal md:whitespace-nowrap leading-[0.85] md:leading-none text-center -skew-x-[15deg] px-4 md:px-0"
		>
			HALL OF FAME
		</p>
	</div>

	<div
		class="w-full max-w-[1800px] mx-auto px-4 xl:px-8 relative z-10 flex flex-col xl:flex-row xl:items-start gap-6 xl:gap-0 justify-between"
	>
		<div
			class="pointer-events-none absolute inset-x-0 top-24 z-20 flex justify-between px-4 md:hidden"
		>
			<button
				type="button"
				aria-label="Show Top Comments"
				onclick={() => (panel = panel === 0 ? 2 : panel - 1)}
				class="lb-arrow pointer-events-auto inline-flex size-9 items-center justify-center"
			>
				<svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
					<path
						fill-rule="evenodd"
						d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z"
						clip-rule="evenodd"
					/>
				</svg>
			</button>
			<button
				type="button"
				aria-label="Show Top Anime"
				onclick={() => (panel = panel === 2 ? 0 : panel + 1)}
				class="lb-arrow pointer-events-auto inline-flex size-9 items-center justify-center"
			>
				<svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
					<path
						fill-rule="evenodd"
						d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
						clip-rule="evenodd"
					/>
				</svg>
			</button>
		</div>

		<!-- Top comments -->
		<div
			class="w-full xl:flex flex-col xl:w-[300px] 2xl:w-[380px] shrink-0 lb-panel {panel === 0
				? 'flex'
				: 'hidden'}"
		>
			<div class="mb-6 md:mb-16 text-center">
				<div
					class="relative flex min-h-14 items-center justify-center px-12 select-none xl:min-h-0 xl:px-0"
				>
					<h2
						class="text-2xl font-black italic text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.2)] tracking-widest uppercase"
					>
						Top Comments
					</h2>
				</div>
				<div class="mt-1">
					<RangeSelect value={range} onchange={setRange} />
				</div>
			</div>

			<div class="lb-list flex flex-col gap-3" style={`row-gap: ${commentsGap}px`}>
				{#if comments.length === 0}
					<div
						class="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-[11px] text-white/60"
					>
						No comments this week yet.
					</div>
				{/if}
				{#each visibleComments as c, __key (c.rank + ':' + __key)}
					<article
						class="dg-card relative flex items-start gap-3 w-full p-4 rounded-xl hover:-translate-y-[1px] animate-in fade-in-0 slide-in-from-top-2 duration-300 ease-out fill-mode-backwards"
					>
						{#if c.href}
							<a
								class="absolute inset-0 z-0 rounded-xl"
								href={c.href}
								aria-label="Open comment thread"
							></a>
						{/if}
						<div class="flex flex-col items-center gap-2 shrink-0">
							<span class="rank-digit {c.rank <= 3 ? `rank-${c.rank}` : ''}">{c.rank}</span>
							<div class="relative size-8 shrink-0">
								<Avatar
									src={c.avatar}
									name={c.name}
									size={32}
									class="size-full rounded-full object-cover border border-white/10 bg-black/40"
								/>
								{#if c.frame}
									<img
										class="avatar-frame-overlay"
										src={decorUrl(c.frame)}
										alt=""
										style="z-index: 0;"
										loading="eager"
									/>
								{/if}
							</div>
						</div>
						<div class="flex flex-col flex-1 min-w-0">
							<div class="flex items-center gap-2 mb-1">
								<!-- Sits above the row-wide overlay: the name opens the profile, not the thread. -->
								<a
									href={`/@${c.author}`}
									class="relative z-10 font-bold text-[11px] uppercase tracking-wider truncate hover:text-primary"
								>
									<RankedName
										name={c.author}
										level={c.level ?? 1}
										color={c.rn_color || rankColor(c.level)}
										cls={c.rn_class}
										delay={c.rn_delay}
									/>
								</a>
								<span class="text-[10px] text-[#7d8595] shrink-0">• {c.ago}</span>
							</div>
							<p class="text-sm text-[#e5e7eb] font-medium leading-relaxed mb-3 line-clamp-3">
								{c.body}
							</p>
							<div class="flex items-center gap-6 mt-auto">
								<button
									type="button"
									aria-label={`${c.likes} likes. Like this comment`}
									aria-pressed={c.user_vote === 1}
									onclick={() => vote(c, 1)}
									class="relative z-10 flex items-center gap-1.5 transition-colors text-[#9ca3af] hover:text-primary"
									class:text-primary={c.user_vote === 1}
								>
									<span class="p-1.5 rounded-md transition-colors hover:bg-primary/10">
										<svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"
											><path
												d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z"
											/></svg
										>
									</span>
									<span class="text-xs font-semibold">{c.likes}</span>
								</button>
								<button
									type="button"
									aria-label={`${c.dislikes} dislikes. Dislike this comment`}
									aria-pressed={c.user_vote === -1}
									onclick={() => vote(c, -1)}
									class="relative z-10 flex items-center gap-1.5 transition-colors text-[#9ca3af] hover:text-rose-400"
									class:text-rose-400={c.user_vote === -1}
								>
									<span class="p-1.5 rounded-md transition-colors hover:bg-rose-400/10">
										<svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"
											><path
												d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z"
											/></svg
										>
									</span>
									<span class="text-xs font-semibold">{c.dislikes}</span>
								</button>
								<span
									class="relative z-10 flex items-center gap-1.5 text-[#9ca3af] group ml-auto mr-1 pointer-events-none"
								>
									<div class="p-1.5 rounded-md transition-colors">
										<svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"
											><path
												fill-rule="evenodd"
												clip-rule="evenodd"
												d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z"
											/></svg
										>
									</div>
									<span class="text-xs font-semibold group-hover:text-blue-400">{c.replies}</span>
								</span>
							</div>
						</div>
					</article>
				{/each}
			</div>
			{#if comments.length > 6}
				<button
					type="button"
					onclick={() => (showAllComments = !showAllComments)}
					class="dg-more mt-3 flex w-full items-center justify-center gap-2 py-2.5 text-[.62rem] font-bold uppercase tracking-[0.25em] text-white/50 hover:text-white/85 animate-in fade-in-0 slide-in-from-top-2 duration-300 ease-out fill-mode-backwards"
					style="--tw-animation-delay: 175ms"
				>
					{showAllComments ? 'Show less' : 'View all 20'}
					<svg
						class="size-3.5 transition-transform duration-300 ease-out"
						viewBox="0 0 20 20"
						fill="currentColor"
						aria-hidden="true"
					>
						<path
							fill-rule="evenodd"
							d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
							clip-rule="evenodd"
						/>
					</svg>
				</button>
			{/if}
		</div>

		<div
			class="flex-1 flex-col items-center w-full min-w-0 max-w-[560px] lb-panel {panel === 1
				? 'flex'
				: 'hidden'} xl:flex"
		>
			<div class="mb-16 text-center">
				<div
					class="relative flex min-h-14 items-center justify-center px-12 select-none xl:min-h-0 xl:px-0"
				>
					<h1
						class="text-4xl md:text-5xl font-black italic text-white drop-shadow-[0_0_20px_rgba(255,255,255,0.2)] tracking-widest uppercase"
					>
						Global Ranking
					</h1>
				</div>
				<div class="mt-2">
					<div class="flex items-center justify-center gap-1.5">
						<RangeSelect value={range} onchange={setRange} size="md" />
						<span class="text-xs text-white/30" aria-hidden="true">•</span>
						<LimitSelect value={limit} onchange={setLimit} size="md" />
					</div>
				</div>
			</div>
			<div
				class="podium-grid grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-3 w-full max-w-[570px] mx-auto mb-10 md:mb-16 px-3 md:px-0"
			>
				{#each podiumOrder as order, __key (order + ':' + __key)}
					{@const p = podium.find((x) => x.rank === order)}
					{#if !p}
						<div
							class="flex flex-col justify-end h-full transform origin-bottom {wrapScale[order]} {podiumVisualOrder[order]}"
						>
							<div
								class="relative rounded-xl md:rounded-2xl flex flex-col items-center justify-center gap-2 md:gap-3 aspect-[3/4] border-[1.5px] md:border-[3px] border-dashed border-white/15 bg-gradient-to-b from-[#0e0e0e] to-[#080808] px-2 text-center"
							>
								<span
									class="font-black italic text-white/10 text-[3rem] md:text-[6rem] leading-none"
									>{order}</span
								>
								<span
									class="text-[8px] md:text-[10px] font-black uppercase tracking-widest text-white/60"
									>Open slot</span
								>
								<button
									type="button"
									onclick={() => invite()}
									class="text-[9px] md:text-[11px] font-bold uppercase tracking-wider text-primary hover:underline"
									>Invite a friend</button
								>
							</div>
						</div>
					{:else if p}
						<div
							class="flex flex-col justify-end h-full transform origin-bottom {wrapScale[p.rank]} {podiumVisualOrder[p.rank]}"
						>
							<a
								href={`/@${p.name}`}
								class="podium-card relative group rounded-xl md:rounded-2xl overflow-hidden flex flex-col items-center justify-between gap-1.5 py-2.5 md:py-4 px-1 md:px-4 transition duration-500 hover:scale-[1.03] hover:-translate-y-2 aspect-[3/4] border-[1.5px] md:border-[3px] {tone[
									p.rank
								].border} bg-gradient-to-b from-[#151515] {tone[p.rank].bg} {tone[p.rank].shadow}"
							>
								<div
									class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[4rem] md:text-[10rem] font-black italic text-white/[0.04] pointer-events-none select-none"
								>
									{p.rank}
								</div>
								<div
									class="relative z-10 flex w-full flex-1 min-h-0 flex-col items-center justify-start gap-1 md:gap-2"
								>
									<div class="relative size-11 md:size-16 shrink-0">
										{#if p.profileEffect}<ProfileEffect id={p.profileEffect} layer="behind" />{/if}
										<div
											class="size-full rounded-full overflow-hidden border md:border-4 bg-black {avatarBorder[
												p.rank
											]}"
										>
											<Avatar src={p.avatar} name={p.name} size={96} />
										</div>
										{#if p.frame}
											<img
												class="avatar-frame-overlay"
												src={decorUrl(p.frame)}
												alt=""
												style="z-index: 0;"
												loading="eager"
											/>
										{/if}
									</div>
									<div
										class="flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 overflow-hidden px-0.5"
									>
										{#if V1_TITLES[p.titleSeen ?? '']}
											<span
												class="title-tag title-tag-sm {V1_TITLES[p.titleSeen ?? ''].variant ===
												'godslayer'
													? 'title-godslayer'
													: ''}"
												style="--tt:{V1_TITLES[p.titleSeen ?? ''].color}"
												><TitleIcon id={p.titleSeen ?? ''} />{V1_TITLES[p.titleSeen ?? '']
													.name}</span
											>
										{/if}
										<div class="flex max-w-full min-w-0 items-center gap-1">
											<RankedName
												name={p.name}
												level={p.level ?? 1}
												color={p.rn_color || rankColor(p.level)}
												cls={p.rn_class}
												delay={p.rn_delay}
												class="block min-w-0 max-w-full shrink truncate whitespace-nowrap text-center text-[10px] md:text-base font-black italic uppercase tracking-wide drop-shadow-md"
											/>
											{#if p.role === 'Admin'}<span
													class="shrink-0 rounded bg-amber-400/15 px-1 py-0.5 text-[7px] font-black uppercase text-amber-200"
													>Owner</span
												>{/if}{#if p.donator}<span class="flex shrink-0 items-center"
													><DonatorBadge /></span
												>{/if}
										</div>
									</div>
								</div>
								<div
									class="bg-black/60 backdrop-blur-md rounded md:rounded-xl px-1.5 py-1 md:px-4 md:py-2 border border-white/10 flex flex-col items-center"
								>
									<span
										class="text-[6px] md:text-[10px] font-black italic uppercase tracking-widest text-white/60 mb-0 md:mb-1"
										>{rank.board ?? 'Total XP'}</span
									>
									<span
										class="text-base font-black italic text-white tracking-tighter drop-shadow-md md:hidden {tone[
											p.rank
										].text}"
									>
										{compact(p.xp)}
									</span>
									<span
										class="text-3xl font-black italic text-white tracking-tighter drop-shadow-md hidden md:block {tone[
											p.rank
										].text}"
									>
										{p.xp}
									</span>
								</div>
							</a>
						</div>
					{/if}
				{/each}
			</div>

			<div
				class="flex flex-1 flex-col w-full max-w-[580px] mx-auto pt-8 border-t border-white/10 relative"
			>
				<div
					class="absolute -top-3 left-1/2 -translate-x-1/2 w-max whitespace-nowrap bg-black px-4 text-[10px] md:text-xs font-royal tracking-[0.3em] uppercase text-white/50"
				>
					THE CONTENDERS
				</div>
				{#if !contenders.length}
					<p
						class="py-6 text-center text-[9px] md:text-xs uppercase tracking-[0.08em] md:tracking-[0.25em] text-white/60"
					>
						Ranks 4–{limit} are open. Watch and comment to claim one.
					</p>
				{/if}
				<div
					class="flex items-center gap-1 w-full h-8 md:h-10 mb-2 pr-1 md:pr-2 {contenders.length
						? ''
						: 'hidden'}"
				>
					<div class="w-8 md:w-16"></div>
					<div class="flex-1"></div>
					<div class="w-24 md:w-36 text-center">
						<span class="font-black text-sm md:text-2xl text-white drop-shadow-md italic">XP</span>
					</div>
					<div class="w-12 md:w-20 text-center">
						<span class="font-black text-sm md:text-2xl text-white/50 drop-shadow-md italic"
							>LVL</span
						>
					</div>
				</div>
				<div class="flex flex-col gap-1.5 md:gap-2">
					{#each contenders as c, __key (c.rank + ':' + __key)}
						<a
							class="flex items-stretch gap-1 w-full h-12 md:h-14 group hover:scale-[1.01] transition-transform duration-200"
							href={c.href}
						>
							<div class="w-8 md:w-16 flex items-center justify-center">
								<span
									class="font-black text-lg md:text-3xl italic text-white drop-shadow-lg opacity-80"
									>{c.rank}</span
								>
							</div>
							<div
								class="flex-1 bg-[#111]/90 flex items-center -skew-x-[15deg] px-3 md:px-6 shadow-lg border-l-2 md:border-l-[6px] border-[#333] hover:border-white/50 transition-colors"
							>
								<div class="flex items-center gap-2 md:gap-4 skew-x-[15deg] w-full min-w-0">
									<div class="relative size-6 md:size-10 shrink-0">
										{#if c.profileEffect}<ProfileEffect id={c.profileEffect} layer="behind" />{/if}
										<Avatar
											src={c.avatar}
											name={c.name}
											size={40}
											class="rounded-full border border-white/10"
										/>
										{#if c.frame}
											<img
												class="avatar-frame-overlay"
												src={decorUrl(c.frame)}
												alt=""
												style="z-index: 0;"
												loading="eager"
											/>
										{/if}
									</div>
									<div class="flex min-w-0 flex-col gap-0.5">
										{#if V1_TITLES[c.titleSeen ?? '']}
											<span
												class="title-tag title-tag-sm {V1_TITLES[c.titleSeen ?? ''].variant ===
												'godslayer'
													? 'title-godslayer'
													: ''}"
												style="--tt:{V1_TITLES[c.titleSeen ?? ''].color}"
												><TitleIcon id={c.titleSeen ?? ''} />{V1_TITLES[c.titleSeen ?? '']
													.name}</span
											>
										{/if}
										<span
											class="flex items-center gap-1 font-black text-xs md:text-xl uppercase tracking-widest truncate drop-shadow-md"
										>
											<RankedName
												name={c.name}
												color={c.rn_color || rankColor(c.level)}
												cls={c.rn_class}
												delay={c.rn_delay}
											/>
											{#if c.role === 'Admin'}<span
													class="rounded bg-amber-400/15 px-1 py-0.5 text-[7px] font-black uppercase text-amber-200"
													>Owner</span
												>{/if}
										</span>
									</div>
								</div>
							</div>
							<div
								class="w-24 md:w-36 flex items-center justify-center -skew-x-[15deg] shadow-[inset_0_0_20px_rgba(0,0,0,0.2)] shrink-0 bg-white text-black px-1"
							>
								<span
									class="font-black text-xs md:text-2xl skew-x-[15deg] tracking-tighter drop-shadow-sm truncate"
								>
									{c.xp}
								</span>
							</div>
							<div
								class="w-12 md:w-20 bg-[#161616] flex items-center justify-center -skew-x-[15deg] shadow-[inset_0_0_10px_rgba(0,0,0,0.8)] shrink-0 border-r-2 md:border-r-[6px] border-[#333]"
							>
								<span class="font-black text-xs md:text-xl text-white/80 skew-x-[15deg]"
									>{c.lvl}</span
								>
							</div>
						</a>
					{/each}
				</div>
			</div>
		</div>
		<!-- Top anime -->
		<div
			class="w-full xl:flex flex-col xl:w-[300px] 2xl:w-[380px] shrink-0 lb-panel {panel === 2
				? 'flex'
				: 'hidden'}"
		>
			<div class="mb-6 md:mb-16 text-center">
				<div
					class="relative flex min-h-14 items-center justify-center px-12 select-none xl:min-h-0 xl:px-0"
				>
					<h2
						class="text-2xl font-black italic text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.2)] tracking-widest uppercase"
					>
						Top Anime
					</h2>
				</div>
				<div class="mt-1">
					<RangeSelect value={range} onchange={setRange} />
				</div>
			</div>

			<div class="lb-list flex flex-col gap-3" style="row-gap: 27px">
				{#each visibleAnime as a, __key (a.href + ':' + __key)}
					<a
						class="dg-card dg-accent flex items-stretch gap-3.5 w-full p-3 md:p-4 rounded-xl hover:-translate-y-[1px] group animate-in fade-in-0 slide-in-from-top-2 duration-300 ease-out fill-mode-backwards"
						href={a.href}
					>
						<div
							class="relative shrink-0 w-[72px] h-[108px] md:w-[80px] md:h-[120px] rounded-[7px] overflow-hidden shadow-[0_6px_16px_rgba(0,0,0,0.5)] border border-white/10 bg-white/[0.03]"
						>
							<img
								class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
								src={a.cover}
								alt={a.title}
								loading="eager"
							/>
							<div
								class="absolute top-0 left-0 bg-black/90 text-white font-black text-[10px] md:text-xs px-2.5 py-1 rounded-br-md border-r border-b border-white/10"
							>
								#{a.rank}
							</div>
							<div
								class="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-7 pb-1.5 px-1.5 flex flex-col items-center gap-1"
							>
								<div class="flex items-center gap-px" aria-hidden="true">
									{#each [1, 2, 3, 4, 5] as star}
										<svg
											class="size-[7px] {star <= Math.round(Number(a.score) / 2)
												? 'text-primary'
												: 'text-white/25'}"
											viewBox="0 0 20 20"
											fill="currentColor"
											><path
												d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z"
											/></svg
										>
									{/each}
								</div>
								<span
									class="rounded-[3px] bg-black/70 px-1.5 py-0.5 text-[10px] md:text-[11px] font-black text-white"
									>{a.score}</span
								>
							</div>
						</div>
						<div class="flex flex-col flex-1 min-w-0 py-0.5">
							<h3 class="font-black text-[.95rem] uppercase tracking-wide text-white truncate mb-1">
								{a.title}
							</h3>
							<p class="text-[.72rem] text-[#9ca3af] font-medium leading-relaxed line-clamp-2 mb-2">
								{a.desc}
							</p>
							<div class="flex items-center gap-4 mt-auto border-t border-white/5 pt-2.5">
								<div class="flex items-center gap-1.5 text-[#9ca3af]">
									<svg
										class="size-3.5"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										aria-hidden="true"
										><path
											d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
										></path><circle cx="12" cy="12" r="3"></circle></svg
									>
									<span class="text-[.68rem] font-bold">{short(a.views)}</span>
								</div>
								<div class="flex items-center gap-1.5 text-[#9ca3af]">
									<svg
										class="size-3.5"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										aria-hidden="true"
										><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg
									>
									<span class="text-[.68rem] font-bold">{short(a.saves)}</span>
								</div>
								<div class="flex items-center gap-1 ml-auto">
									<span
										class="text-[.6rem] font-bold bg-white/[0.05] text-[#9ca3af] px-2 py-1 uppercase tracking-widest [clip-path:polygon(4px_0,100%_0,100%_calc(100%-4px),calc(100%-4px)_100%,0_100%,0_4px)]"
									>
										{a.episodes ? a.episodes + ' EPS' : '? EPS'}
									</span>
								</div>
							</div>
						</div>
					</a>
				{/each}
			</div>
			{#if topAnime.length > 5}
				<button
					type="button"
					onclick={() => (showAllAnime = !showAllAnime)}
					class="dg-more mt-3 flex w-full items-center justify-center gap-2 py-2.5 text-[.62rem] font-bold uppercase tracking-[0.25em] text-white/50 hover:text-white/85 animate-in fade-in-0 slide-in-from-top-2 duration-300 ease-out fill-mode-backwards"
					style="--tw-animation-delay: 175ms"
				>
					{showAllAnime ? 'Show less' : 'View all 20'}
					<svg
						class="size-3.5 transition-transform duration-300 ease-out"
						viewBox="0 0 20 20"
						fill="currentColor"
						aria-hidden="true"
					>
						<path
							fill-rule="evenodd"
							d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
							clip-rule="evenodd"
						/>
					</svg>
				</button>
			{/if}
		</div>
	</div>
</div>

<ShareDialog
	open={shareOpen}
	invite
	title="Join me on ReAnime"
	url={typeof location !== 'undefined' ? location.origin : ''}
	onclose={() => (shareOpen = false)}
/>
