<script lang="ts">
	import { onMount } from 'svelte';
	import '$lib/vendor/profile-route.css';
	import { FRAME_ART } from '$lib/cosmetics';
	import { page } from '$app/state';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import WatchlistCard from '$lib/components/WatchlistCard.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { etDate, etDayKey } from '$lib/time';
	import { tierForLevel } from '$lib/tier';
	import StatsCard from '$lib/components/StatsCard.svelte';
	import { menuGlass } from '$lib/glass';
	import RankedName from '$lib/components/RankedName.svelte';
	import '$lib/vendor/reanime-plates.css';
	import '$lib/vendor/titles.css';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import DonatorBadge from '$lib/components/DonatorBadge.svelte';
	import TitleIcon from '$lib/components/TitleIcon.svelte';
	import { V1_TITLES } from '$lib/v1-titles';

	const data = $derived(page.data as any);
	const user = $derived(data.user);
	const xp = $derived(data.xpPublic ?? { level: 1, xpIntoLevel: 0, xpLevelCost: 22 });
	// Counts come from the server so the pills stay right when the list is
	// paged; the rows on screen are only one window of it.
	const folderCounts = $derived<Record<string, number>>(data.watchlist?.folderCounts ?? {});
	const joined = $derived(user?.joinDate ? etDate(user.joinDate) : '');
	// The back of the stats card prints the join date as 2026.07.28.
	const joinedStamp = $derived(
		user?.joinDate ? (etDayKey(user.joinDate) || '').replaceAll('-', '.') : ''
	);
	const into = $derived(Math.max(0, xp.xpIntoLevel ?? 0));
	const need = $derived(Math.max(1, xp.xpLevelCost ?? 1));
	const tier = $derived(tierForLevel(xp.level));
	// v1 frames are image URLs; v2 frames are ids into FRAME_ART.
	const frameSrc = $derived(
		FRAME_ART[user?.avatarFrame ?? ''] ??
			(String(user?.avatarFrame ?? '').startsWith('http') ? user.avatarFrame : '')
	);
	const intoLabel = $derived(Math.round(into).toLocaleString('en-US'));
	const needLabel = $derived(Math.round(need).toLocaleString('en-US'));
	const pct = $derived(Math.min(100, (into / need) * 100));
	// The list's own status rides on the row, not on the anime it points at, so
	// it is carried across: the pills count and filter by it.
	const items = $derived<any[]>(
		(data.watchlist?.data ?? [])
			.filter((row: any) => row.anime ?? row)
			.map((row: any) => ({
				...(row.anime ?? row),
				watchStatus: row.status,
				progress: row.progress ?? 0,
				score: row.score ?? 0
			}))
	);
	const TABS = [
		{ name: 'All', icon: '' },
		{ name: 'Watching', icon: 'play' },
		{ name: 'Rewatching', icon: 'repeat' },
		{ name: 'Planning', icon: 'clock' },
		{ name: 'Completed', icon: 'check' },
		{ name: 'Paused', icon: 'pause' },
		{ name: 'Dropped', icon: 'x' }
	] as const;
	type TabName = (typeof TABS)[number]['name'];
	let tab = $state<TabName>('All');
	let optionsOpen = $state(false);
	let cardOpen = $state(false);
	// The reference fills the level bar on arrival: it mounts at zero and eases to
	// the real ratio over 1s, so the bar reads as progress rather than a rule.
	let barPct = $state(0);
	// The reference keeps the add-friend control on the profile itself, beside the
	// info and activity buttons; a guest gets the sign-in nudge instead.
	let friendState = $state<'idle' | 'sent' | 'friend'>('idle');
	async function addFriend() {
		if (session.user?.id === user?.id) return;
		if (!session.user) {
			toasts.push('Sign in', 'Sign in to add friends.', 'error');
			return;
		}
		try {
			await post('/api/v1/friends/add', { username: user?.username });
			friendState = 'sent';
			toasts.push('Request sent', `${user?.username} will see it in Requests.`, 'success');
		} catch (err) {
			toasts.push('Could not send', err instanceof Error ? err.message : 'Try again.', 'error');
		}
	}
	let optionsBtn = $state<HTMLButtonElement | null>(null);
	let optionsWrap = $state<HTMLElement | null>(null);

	onMount(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			barPct = pct;
			return;
		}
		const raf = requestAnimationFrame(() => (barPct = pct));
		return () => cancelAnimationFrame(raf);
	});

	function closeOptions(refocus = false) {
		optionsOpen = false;
		if (refocus) optionsBtn?.focus();
	}

	$effect(() => {
		if (!optionsOpen) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') closeOptions(true);
		};
		// The full-screen catcher is `position: fixed`, which a transformed ancestor
		// turns into "cover this box only", so the menu stayed open for a click
		// anywhere else on the page. Listen on the document instead.
		const onDown = (e: PointerEvent) => {
			const target = e.target as Node | null;
			if (target && (optionsWrap?.contains(target) || optionsBtn?.contains(target))) return;
			closeOptions();
		};
		document.addEventListener('keydown', onKey);
		document.addEventListener('pointerdown', onDown, true);
		return () => {
			document.removeEventListener('keydown', onKey);
			document.removeEventListener('pointerdown', onDown, true);
		};
	});
	const metrics = $derived({
		grind: data.statsPublic?.episodesWatched ?? 0,
		binge: data.statsPublic?.inList?.completed ?? 0,
		streak: data.statsPublic?.daysWatched ?? 0,
		social: data.friends ?? 0,
		support: data.credits ?? 0
	});
	async function copyProfileUrl() {
		try {
			await navigator.clipboard.writeText(`${location.origin}/@${user?.username ?? ''}`);
			toasts.push('Profile URL copied', undefined, 'success');
		} catch {
			toasts.push('Could not copy the link', undefined, 'error');
		}
	}
	const statusOf = (anime: any) =>
		String(anime?.watchStatus ?? anime?.watch_status ?? '')
			.trim()
			.toLowerCase();
	const tabCount = (name: TabName) =>
		folderCounts[name] ??
		(name === 'All'
			? items.length
			: items.filter((anime) => statusOf(anime) === name.toLowerCase()).length);
	const visible = $derived(
		tab === 'All' ? items : items.filter((anime) => statusOf(anime) === tab.toLowerCase())
	);

	const seen = $derived(data.statsPublic ?? null);
	const stats = $derived([
		{ label: 'Completed', value: folderCounts.Completed ?? 0 },
		{ label: 'Watching', value: folderCounts.Watching ?? 0 },
		{ label: 'Planning', value: folderCounts.Planning ?? 0 }
	]);
	const followers = $derived(Number(data.followers ?? 0));
	const following = $derived(Number(data.following ?? 0));
	const shards = $derived(Number(data.shards ?? 0));
	const credits = $derived(Number(data.credits ?? 0));
	const favorites = $derived<any[]>(data.favorites ?? []);

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(location.href);
			toasts.push('Profile', 'Link copied', 'success');
		} catch {
			toasts.push('Profile', 'Could not copy link', 'error');
		}
	}
</script>

<svelte:head>
	<title>{user?.username ?? 'User'} (@{user?.username ?? 'user'}) — CloudHub</title>
</svelte:head>

<div class="min-h-screen bg-[#070707] text-white">
	<div
		class="relative sb-bleed sb-bleed-bg -mt-16 h-52 sm:h-64 md:h-80 lg:h-96 w-full overflow-hidden border-b-0 lg:border-b lg:border-white/5 bg-[#070707] pt-16"
	>
		<div
			class="sb-bleed-layer pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
		>
			<div class="cover-canvas relative h-full w-full">
				{#if user?.banner}
					<img
						src={user.banner}
						alt=""
						aria-hidden="true"
						class="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
						loading="eager"
						onerror={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')}
					/>
				{/if}
				<div
					class="absolute inset-x-0 top-0 h-px pointer-events-none z-10"
					style="background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.12) 25%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.12) 75%, transparent 100%)"
				></div>
				<div
					class="absolute -top-24 -left-16 h-[28rem] w-[32rem] rounded-full pointer-events-none opacity-30 blur-[90px]"
					style="background: radial-gradient(circle, color-mix(in oklab, var(--primary) 60%, transparent) 0%, transparent 70%)"
				></div>
				<div
					class="absolute -top-28 right-0 h-[30rem] w-[34rem] rounded-full pointer-events-none opacity-25 blur-[100px]"
					style="background: radial-gradient(circle, rgba(99,102,241,0.6) 0%, rgba(139,92,246,0.2) 40%, transparent 70%)"
				></div>
				<div
					class="absolute bottom-0 inset-x-0 h-44 pointer-events-none opacity-20 blur-3xl"
					style="background: radial-gradient(ellipse 60% 50% at 50% 100%, color-mix(in oklch, var(--primary) 45%, transparent) 0%, transparent 70%)"
				></div>
				{#if user?.profileEffect}
					<ProfileEffect id={user.profileEffect} layer="banner" />
				{/if}
				<div class="cover-micro-grid absolute inset-0 pointer-events-none opacity-40"></div>
				<div class="cover-vignette absolute inset-0 pointer-events-none"></div>
				{#if favorites.length}
					<div
						class="pointer-events-auto absolute right-4 top-20 z-30 hidden items-start gap-2 lg:flex"
					>
						{#each favorites.slice(0, 3) as fav, __key (String(fav.anilist_id) + ':' + __key)}
							<a
								href={`/anime/${fav.anilist_id}`}
								class="group w-28 shrink-0 transition-transform duration-200 hover:-translate-y-1 hover:scale-105 lg:w-32"
								title={fav.title}
							>
								<div
									class="aspect-[2/3] overflow-hidden rounded-md border border-white/15 bg-zinc-900 shadow-lg"
								>
									<img
										src={fav.cover}
										alt={fav.title}
										loading="eager"
										class="h-full w-full object-cover transition-transform group-hover:scale-105"
									/>
								</div>
								<span
									class="mt-1 block truncate text-[10px] font-medium text-zinc-200 group-hover:text-primary"
									>{fav.title}</span
								>
							</a>
						{/each}
					</div>
				{/if}
			</div>
			<div
				class="banner-glass-top absolute inset-x-0 top-0 h-24 sm:h-32 z-[1] pointer-events-none"
			></div>
			<div
				class="banner-glass-bottom absolute inset-x-0 bottom-0 h-32 sm:h-40 lg:inset-0 lg:h-full z-[2] pointer-events-none"
			></div>
		</div>
	</div>

	<div
		class="relative z-10 mx-auto max-w-7xl -mt-12 sm:-mt-14 lg:-mt-24 px-4 sm:px-6 md:px-8 pb-4 sm:pb-6"
	>
		<div
			class="flex w-full flex-col items-center gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8"
		>
			<div class="flex flex-col items-center gap-4 lg:flex-row lg:items-end lg:gap-6">
				<div class="relative shrink-0 h-24 w-24 sm:h-28 sm:w-28 lg:h-36 lg:w-36">
					{#if user?.profileEffect}
						<ProfileEffect id={user.profileEffect} layer="behind" />
					{/if}
					<div
						class="relative z-10 h-full w-full overflow-hidden rounded-full border-4 border-[#070707] shadow-2xl"
					>
						<img src={user?.pfp || '/rover.jpg'} alt="" class="h-full w-full object-cover" />
						{#if frameSrc}
							<img
								src={frameSrc}
								alt=""
								aria-hidden="true"
								class="pointer-events-none absolute object-contain"
								style="inset:-18%;width:136%;height:136%"
							/>
						{/if}
					</div>
					{#if user?.profileEffect}
						<ProfileEffect id={user.profileEffect} layer="front" />
					{/if}
					<button
						type="button"
						class="group/crest absolute -bottom-2 lg:-bottom-2.5 left-1/2 z-30 flex min-h-11 w-[38px] -translate-x-1/2 items-center justify-center cursor-pointer transition-all duration-300 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06b6d4]/60 rounded-full"
						aria-label="LV {xp.level}, view player stats"
						title="Level {xp.level} ({tier.label}) — Click to view Stats Card"
						onclick={() => (cardOpen = true)}
					>
						<div class="relative flex items-center justify-center transition-all duration-300">
							<svg
								viewBox="0 0 36 42"
								class="h-9 w-[30px] sm:h-10 sm:w-[34px] lg:h-11 lg:w-[38px] drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)] transition-all duration-300"
								style="filter: drop-shadow(0 4px 12px rgba(0,0,0,0.9)) drop-shadow(0 0 6px rgba(6,182,212,0.4))"
								aria-hidden="true"
							>
								<defs>
									<linearGradient id="crest-bg-silver" x1="0%" y1="0%" x2="0%" y2="100%">
										<stop offset="0%" stop-color="#1c1f2e" />
										<stop offset="50%" stop-color="#0f111a" />
										<stop offset="100%" stop-color="#07080d" />
									</linearGradient>
								</defs>
								<polygon
									points="18,1.5 34.5,11 34.5,31 18,40.5 1.5,31 1.5,11"
									fill="url(#crest-bg-silver)"
									stroke="#06b6d4"
									stroke-width="1.5"
									stroke-linejoin="round"
								/>
								<polygon
									points="18,4 32,12 32,30 18,38 4,30 4,12"
									fill="none"
									stroke="rgba(255,255,255,0.18)"
									stroke-width="0.75"
									stroke-linejoin="round"
								/>
							</svg>
							<div
								class="absolute inset-0 flex flex-col items-center justify-center pt-0.5 pointer-events-none select-none"
							>
								<span
									class="text-[7px] sm:text-[8px] font-black uppercase tracking-widest leading-none text-[#06b6d4] drop-shadow-[0_0_6px_#06b6d4]"
									>LV</span
								>
								<span
									class="text-[11px] sm:text-xs font-black leading-none text-white mt-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] tabular-nums"
									>{xp.level}</span
								>
							</div>
						</div>
					</button>
				</div>

				<div class="text-center lg:mt-3 lg:pb-2 lg:text-left">
					<div class="mb-1 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
						<div class="flex flex-col items-center gap-1.5 lg:items-start">
							{#if V1_TITLES[user?.title ?? ''] || V1_TITLES[user?.title2 ?? '']}
								<div class="flex flex-wrap items-center justify-center gap-1.5 lg:justify-start">
									{#if V1_TITLES[user?.title ?? '']}
										<span
											class="title-tag title-tag-sm {V1_TITLES[user?.title ?? ''].variant ===
											'godslayer'
												? 'title-godslayer'
												: ''}"
											style="--tt:{V1_TITLES[user?.title ?? ''].color}"
											><TitleIcon id={user?.title ?? ''} />{V1_TITLES[user?.title ?? ''].name}</span
										>
									{/if}
									{#if V1_TITLES[user?.title2 ?? '']}
										<span
											class="title-tag title-tag-sm {V1_TITLES[user?.title2 ?? ''].variant ===
											'godslayer'
												? 'title-godslayer'
												: ''}"
											style="--tt:{V1_TITLES[user?.title2 ?? ''].color}"
											><TitleIcon id={user?.title2 ?? ''} />{V1_TITLES[user?.title2 ?? '']
												.name}</span
										>
									{/if}
								</div>
							{/if}
							<div class="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
								<h1
									class="text-5xl font-extrabold tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] sm:text-6xl lg:text-7xl {user?.nameplate
										? ''
										: tier.nameTrophyClass}"
									style="font-size:64px"
								>
									<RankedName
										name={user?.displayName || user?.username || ''}
										level={xp.level}
										plate={user?.nameplate ?? ''}
									/>
								</h1>
								{#each user?.badges ?? [] as badge}
									{#if badge === 'DONATOR'}
										<DonatorBadge />
									{:else if badge === 'Owner'}
										<span
											class="inline-flex items-center gap-1 rounded-md border border-amber-300/50 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200"
										>
											<svg
												viewBox="0 0 24 24"
												class="h-3 w-3"
												fill="currentColor"
												aria-hidden="true"
												><path d="M3 7l4 3 5-6 5 6 4-3-2 11H5L3 7z" /><path
													d="M5 19h14v2H5z"
												/></svg
											>
											Owner
										</span>
									{:else}
										<span
											class="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200"
											>{badge}</span
										>
									{/if}
								{/each}
							</div>
						</div>
						<div class="relative -ml-1" bind:this={optionsWrap}>
							<button
								bind:this={optionsBtn}
								type="button"
								class="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 border border-white/10 backdrop-blur-md text-zinc-200 shadow-sm transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
								aria-label="Profile options"
								title="Profile Info"
								aria-expanded={optionsOpen}
								onclick={() => (optionsOpen = !optionsOpen)}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									class="h-4 w-4"
									aria-hidden="true"
									><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path
										d="M12 8h.01"
									/></svg
								>
							</button>
							{#if optionsOpen}
								<div
									class="pf-menu-close"
									role="button"
									tabindex="-1"
									aria-label="Close menu"
									onclick={() => closeOptions()}
								></div>
								<div {@attach menuGlass({ radius: 10 })} class="lg-frost pf-menu" role="menu">
									<p class="pf-menu-note">Also known as #{user?.username}</p>
									<button
										type="button"
										role="menuitem"
										onclick={() => {
											copyProfileUrl();
											closeOptions();
										}}>Copy Profile URL</button
									>
									<a role="menuitem" href="/xp">XP details and daily limits</a>
								</div>
							{/if}
						</div>
						{#if session.user && session.user.id !== user?.id}
							<button
								type="button"
								class="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 border border-white/10 backdrop-blur-md text-zinc-200 shadow-sm transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-60"
								aria-label="Add friend"
								title={friendState === 'friend'
									? 'Friends'
									: friendState === 'sent'
										? 'Request sent'
										: 'Add friend'}
								disabled={friendState !== 'idle'}
								onclick={addFriend}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									class="h-4 w-4"
									aria-hidden="true"
									><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle
										cx="9"
										cy="7"
										r="4"
									/>
									<line x1="19" x2="19" y1="8" y2="14" /><line
										x1="22"
										x2="16"
										y1="11"
										y2="11"
									/></svg
								>
							</button>
						{/if}
						<a
							href="/@{user?.username}/activity"
							aria-label="Activity"
							class="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 border border-white/10 backdrop-blur-md text-zinc-200 shadow-sm transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
						>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								class="h-4 w-4"
								aria-hidden="true"
								><path
									d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"
								/></svg
							>
						</a>
					</div>

					<p
						class="mb-2 hidden text-sm font-semibold text-zinc-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] lg:block"
					>
						@{user?.username}
					</p>

					<div
						class="flex flex-wrap items-center justify-center gap-3 text-xs text-zinc-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] lg:justify-start"
					>
						<span class="flex items-center gap-1.5">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								class="h-3.5 w-3.5"
								aria-hidden="true"
								><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4" /><path
									d="M8 2v4"
								/><path d="M3 10h18" /></svg
							>
							Joined {joined}
						</span>
						<span class="flex items-center gap-1.5">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								class="h-3.5 w-3.5"
								aria-hidden="true"
								><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path
									d="M16 3.128a4 4 0 0 1 0 7.744"
								/><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="4" /></svg
							>
							{data.friends ?? 0} friends
						</span>
					</div>

					<div
						class="mt-2 flex w-[170px] lg:w-full lg:max-w-[240px] flex-col justify-center mx-auto lg:mx-0"
					>
						<div class="mb-1.5 flex items-end justify-between px-0.5">
							<span
								class="text-[10px] font-bold uppercase tracking-wider text-zinc-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
								>Level {xp.level}</span
							>
							<span
								class="text-[10px] font-semibold text-zinc-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
								>{intoLabel} <span class="text-zinc-400">/ {needLabel} XP</span></span
							>
						</div>
						<div
							class="relative h-1.5 w-full rounded-sm bg-black/80 ring-1 ring-white/15 shadow-md"
						>
							<div
								class="bar-shimmer pointer-events-none absolute inset-0 rounded-sm"
								aria-hidden="true"
							></div>
							<div
								class="relative h-full rounded-sm {tier.progressClass} transition-[width] duration-1000 ease-out"
								style="width:{barPct}%"
							>
								<div
									class="absolute right-0 top-0 h-full w-4 rounded-r-sm bg-gradient-to-l from-white to-transparent opacity-60 pointer-events-none"
								></div>
							</div>
						</div>
					</div>
				</div>
			</div>

			<div class="flex shrink-0 gap-6 pb-2 sm:gap-8 lg:gap-12 lg:pb-0">
				{#each stats as stat}
					<div class="text-center">
						<div
							class="text-xl font-bold text-white tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] sm:text-2xl lg:text-3xl"
						>
							{stat.value}
						</div>
						<div
							class="text-[10px] font-bold tracking-wider text-zinc-300 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
						>
							{stat.label}
						</div>
					</div>
				{/each}
			</div>
		</div>
	</div>

	<div class="mx-auto max-w-7xl px-4 pb-3 sm:px-6 md:px-8">
		{#if user?.bio}
			<p
				class="max-w-3xl text-sm leading-relaxed text-zinc-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
			>
				{@html user.bio}
			</p>
		{/if}
		<div
			class="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-semibold text-zinc-400"
		>
			<span
				><span class="text-zinc-200 tabular-nums">{followers.toLocaleString('en-US')}</span> followers</span
			>
			<span
				><span class="text-zinc-200 tabular-nums">{following.toLocaleString('en-US')}</span> following</span
			>
			<span
				><span class="text-zinc-200 tabular-nums">{shards.toLocaleString('en-US')}</span> shards</span
			>
			<span
				><span class="text-zinc-200 tabular-nums">{credits.toLocaleString('en-US')}</span> credits</span
			>
		</div>
	</div>
	<div class="mx-auto min-h-screen max-w-7xl pb-12">
		<div
			class="animate-fade-in relative z-50 border-b border-white/5 bg-[#0a0a0a]/30 px-4 py-4 sm:px-6 md:px-8"
			aria-labelledby="watchlist-heading"
		>
			<div class="flex flex-col gap-4">
				<h2
					id="watchlist-heading"
					class="flex w-full items-center justify-between gap-2 text-lg font-bold tracking-tight text-white"
				>
					<span class="flex items-center gap-2">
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
							class="lucide-icon lucide lucide-bookmark h-5 w-5 text-primary"
							><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></svg
						>
						Watchlist
					</span>
					{#if data.watchlistPrivate}
						<span class="text-sm text-gray-400">Private</span>
					{:else}
						<span class="text-sm text-gray-400"
							><span class="font-bold text-white tabular-nums"
								>{data.watchlist?.total ?? items.length}</span
							> anime</span
						>
					{/if}
				</h2>
				{#if !data.watchlistPrivate}
					<div class="folder-embla overflow-hidden">
						<div class="flex gap-2">
							{#each TABS as entry (entry.name)}
								<button
									type="button"
									aria-pressed={tab === entry.name}
									class="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors {tab ===
									entry.name
										? 'bg-primary text-black'
										: 'bg-[#141414] text-gray-400 hover:bg-[#1a1a1a] hover:text-white'}"
									onclick={() => (tab = entry.name)}
								>
									{#if entry.icon}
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
											class="lucide-icon lucide lucide-{entry.icon} size-3 {tab === entry.name
												? ''
												: entry.name === 'Watching'
													? 'text-primary'
													: entry.name === 'Rewatching'
														? 'text-sky-400'
														: entry.name === 'Planning'
															? 'text-amber-500'
															: entry.name === 'Completed'
																? 'text-green-500'
																: entry.name === 'Paused'
																	? 'text-purple-500'
																	: 'text-red-500'}"
										>
											{#if entry.icon === 'play'}<path
													d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"
												/>{:else if entry.icon === 'repeat'}<path d="m17 2 4 4-4 4" /><path
													d="M3 11v-1a4 4 0 0 1 4-4h14"
												/><path d="m7 22-4-4 4-4" /><path
													d="M21 13v1a4 4 0 0 1-4 4H3"
												/>{:else if entry.icon === 'clock'}<circle cx="12" cy="12" r="10" /><path
													d="M12 6v6l4 2"
												/>{:else if entry.icon === 'check'}<path
													d="M20 6 9 17l-5-5"
												/>{:else if entry.icon === 'pause'}<rect
													x="14"
													y="4"
													width="4"
													height="16"
													rx="1"
												/><rect x="6" y="4" width="4" height="16" rx="1" />{:else}<path
													d="M18 6 6 18"
												/><path d="m6 6 12 12" />{/if}
										</svg>
									{/if}
									<span>{entry.name}</span>
									<span class="opacity-80">({tabCount(entry.name)})</span>
								</button>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		</div>

		<div class="px-4 pt-6 pb-8 sm:px-6 md:px-8">
			{#if data.watchlistPrivate}
				<div class="pf-empty">
					<div class="pf-tile" aria-hidden="true">
						<div class="pf-tile-back"></div>
						<div class="pf-tile-front">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								><path
									d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
								/></svg
							>
						</div>
					</div>
					<h3>Private Watchlist</h3>
					<p>This user has set their watchlist to private.</p>
				</div>
			{:else if items.length}
				{#if items.length}
					<div
						class="wl grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]"
						data-tab={tab.toLowerCase()}
					>
						{#each items as anime, __key (anime.anime_id + ':' + __key)}
							<WatchlistCard
								{anime}
								status={statusOf(anime)}
								progress={anime.progress ?? 0}
								score={anime.score ?? 0}
								hidden={tab !== 'All' && statusOf(anime) !== tab.toLowerCase()}
							/>
						{/each}
					</div>
				{:else}
					<div class="pf-empty">
						<div class="pf-tile" aria-hidden="true">
							<div class="pf-tile-back"></div>
							<div class="pf-tile-front">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M8 12h8" /><path
										d="M12 8v8"
									/></svg
								>
							</div>
						</div>
						<h3>No Anime Found</h3>
						<p>Nothing in {tab}.</p>
					</div>
				{/if}
			{:else}
				<div class="pf-empty">
					<div class="pf-tile" aria-hidden="true">
						<div class="pf-tile-back"></div>
						<div class="pf-tile-front">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								><path d="M4 19.5V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13.5" /><path
									d="M8 9h8M8 13h5"
								/></svg
							>
						</div>
					</div>
					<h3>No Anime Found</h3>
					<p>This user has not added anything to their watchlist.</p>
				</div>
			{/if}
		</div>
	</div>
</div>

<StatsCard
	bind:open={cardOpen}
	username={user?.username ?? ''}
	level={xp.level}
	{metrics}
	memberSince={joinedStamp}
/>

<style>
	.pf {
		position: relative;
		padding-bottom: 2.5rem;
	}
	@keyframes pf-pulse {
		50% {
			opacity: 0.45;
		}
	}
	/* The reference puts a full-screen catcher behind the menu, so any click that
	 * is not on the menu closes it. */
	.bar-shimmer {
		background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.06), transparent);
		background-size: 200% 100%;
		animation: bar-pan 3s linear infinite;
	}
	@keyframes bar-pan {
		from {
			background-position: 100% 0;
		}
		to {
			background-position: -100% 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bar-shimmer {
			animation: none;
		}
	}
	.pf-menu-close {
		position: fixed;
		inset: 0;
		z-index: 40;
		cursor: default;
	}
	.pf-menu {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		z-index: 60;
		display: flex;
		min-width: 208px;
		flex-direction: column;
		gap: 2px;
		padding: 8px;
		background: #0b0c10;
		border: 1px solid rgb(255 255 255 / 0.09);
		border-radius: 10px;
		box-shadow: 0 18px 40px -12px #000c;
	}
	.pf-menu-note {
		padding: 4px 8px 6px;
		font-size: 0.72rem;
		color: #8b929e;
	}
	.pf-menu button {
		min-height: 36px;
		padding: 0 8px;
		font-size: 0.82rem;
		color: #d1d5db;
		text-align: left;
		border-radius: 6px;
	}
	.pf-menu button:hover {
		color: #fff;
		background: rgb(255 255 255 / 0.06);
	}
	/* Two squares, one turned six degrees behind the other: the reference's empty
	   states read at a glance as a stack of cards rather than a lone glyph. */
	.pf-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 6rem 0;
		text-align: center;
	}
	.pf-tile {
		position: relative;
		width: 80px;
		height: 80px;
		margin-bottom: 1.5rem;
	}
	.pf-tile-back,
	.pf-tile-front {
		position: absolute;
		inset: 0;
		border-radius: 6px;
	}
	.pf-tile-back {
		transform: rotate(6deg);
		background: linear-gradient(
			to top right,
			color-mix(in oklab, var(--primary) 20%, transparent),
			color-mix(in oklab, var(--primary) 5%, transparent)
		);
	}
	.pf-tile-front {
		display: flex;
		align-items: center;
		justify-content: center;
		transform: rotate(-3deg);
		border: 1px solid rgb(255 255 255 / 0.1);
		background: #141414;
		box-shadow:
			0 10px 15px -3px rgb(0 0 0 / 0.4),
			0 4px 6px -4px rgb(0 0 0 / 0.4);
		color: var(--primary);
	}
	.pf-tile-front svg {
		width: 32px;
		height: 32px;
	}
	.pf-empty h3 {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
		line-height: 1.75rem;
		font-weight: 900;
		letter-spacing: -0.025em;
		color: #fff;
	}
	.pf-empty p {
		margin: 0;
		max-width: 280px;
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.625;
		color: #a1a1aa;
	}
	@media (max-width: 767px) {
		.pf-head {
			flex-direction: column;
			align-items: stretch;
			gap: 1.5rem;
		}
		.pf-stats {
			justify-content: center;
			padding-top: 0;
			gap: 2.5rem;
		}
		.pf-avatar {
			width: 96px;
			height: 96px;
		}
		.pf-meta {
			padding-top: 1rem;
		}
		.pf-empty {
			padding-top: 3.5rem;
		}
	}
	/* Category tabs filter with one attribute change on the grid; every card stays
   mounted and CSS hides the ones that do not match. No Svelte node churn. */
	.wl[data-tab='watching'] .wl-card:not([data-status='watching']),
	.wl[data-tab='rewatching'] .wl-card:not([data-status='rewatching']),
	.wl[data-tab='planning'] .wl-card:not([data-status='planning']),
	.wl[data-tab='completed'] .wl-card:not([data-status='completed']),
	.wl[data-tab='paused'] .wl-card:not([data-status='paused']),
	.wl[data-tab='dropped'] .wl-card:not([data-status='dropped']) {
		display: none;
	}
</style>
