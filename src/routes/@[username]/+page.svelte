<script lang="ts">
	import { FRAME_ART } from '$lib/cosmetics';
	import { page } from '$app/state';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { etDate } from '$lib/time';
	import { tierForLevel } from '$lib/tier';
	import StatsCard from '$lib/components/StatsCard.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user);
	const xp = $derived(data.xpPublic ?? { level: 1, xpIntoLevel: 0, xpLevelCost: 22 });
	const counts = $derived(data.counts ?? { completed: 0, watching: 0, planning: 0 });
	const joined = $derived(user?.joinDate ? etDate(user.joinDate) : '');
	const into = $derived(Math.max(0, xp.xpIntoLevel ?? 0));
	const need = $derived(Math.max(1, xp.xpLevelCost ?? 1));
	const tier = $derived(tierForLevel(xp.level));
	const intoLabel = $derived((into * 100).toLocaleString('en-US'));
	const needLabel = $derived((need * 100).toLocaleString('en-US'));
	const pct = $derived(Math.min(100, (into / need) * 100));
	const items = $derived<any[]>(
		(data.watchlist?.data ?? []).map((row: any) => row.anime ?? row).filter(Boolean)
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
	const metrics = $derived({
		grind: data.statsPublic?.episodesWatched ?? 0,
		yapper: 0,
		support: data.friends ?? 0,
		binge: data.statsPublic?.inList?.completed ?? 0,
		streak: data.statsPublic?.daysWatched ?? 0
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
		String(anime?.status ?? anime?.watch_status ?? '')
			.trim()
			.toLowerCase();
	const tabCount = (name: TabName) =>
		name === 'All'
			? items.length
			: items.filter((anime) => statusOf(anime) === name.toLowerCase()).length;
	const visible = $derived(
		tab === 'All' ? items : items.filter((anime) => statusOf(anime) === tab.toLowerCase())
	);

	const seen = $derived(data.statsPublic ?? null);
	const stats = $derived([
		{ label: 'Completed', value: counts.completed ?? 0 },
		{ label: 'Watching', value: counts.watching ?? 0 },
		{ label: 'Planning', value: counts.planning ?? 0 }
	]);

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
	<title>{user?.username ?? 'User'} (@{user?.username ?? 'user'}) — ReAnime</title>
</svelte:head>

<div class="pf">
	<div class="pf-banner"><span class="pf-glow" aria-hidden="true"></span></div>

	<div class="pf-wrap">
		<div class="pf-head">
			<div class="pf-id">
				<div class="pf-avatar">
					<img src={user?.pfp || '/rover.jpg'} alt="" />
					{#if FRAME_ART[user?.avatarFrame ?? '']}
						<img
							src={FRAME_ART[user?.avatarFrame ?? '']}
							alt=""
							aria-hidden="true"
							class="pf-frame absolute object-contain pointer-events-none"
							style="inset:-18%;width:136%;height:136%"
						/>
					{/if}
					<button
						type="button"
						class="pf-lv"
						aria-label="LV {xp.level}, view player stats"
						title="Level {xp.level} ({tier.label}) — Click to view Stats Card"
						onclick={() => (cardOpen = true)}
					>
						<svg viewBox="0 0 36 42" class="pf-crest" aria-hidden="true">
							<defs>
								<linearGradient id="pf-crest-bg" x1="0%" y1="0%" x2="0%" y2="100%">
									<stop offset="0%" stop-color="#1c1f2e" />
									<stop offset="50%" stop-color="#0f111a" />
									<stop offset="100%" stop-color="#07080d" />
								</linearGradient>
							</defs>
							<polygon
								points="18,1.5 34.5,11 34.5,31 18,40.5 1.5,31 1.5,11"
								fill="url(#pf-crest-bg)"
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
						<span class="pf-lv-face" aria-hidden="true">
							<span class="pf-lv-label">LV</span>
							<span class="pf-lv-num">{xp.level}</span>
						</span>
					</button>
				</div>

				<div class="pf-meta">
					<div class="pf-name-row">
						<h1 class="pf-name {tier.nameTrophyClass}">{user?.displayName || user?.username}</h1>
						<div class="pf-icons">
							<div class="pf-options">
								<button
									type="button"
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
										aria-hidden="true"
										><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg
									>
								</button>
								{#if optionsOpen}
									<div class="pf-menu" role="menu">
										<p class="pf-menu-note">Also known as #{user?.username}</p>
										<button type="button" role="menuitem" onclick={copyProfileUrl}
											>Copy Profile URL</button
										>
									</div>
								{/if}
							</div>
							<a href="/@{user?.username}/activity" aria-label="Activity">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									aria-hidden="true"><path d="M3 12h3l2-5 3 10 2.5-5H21" /></svg
								>
							</a>
						</div>
					</div>
					<p class="pf-handle">@{user?.username}</p>

					<div class="pf-facts">
						<span>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								aria-hidden="true"
								><rect x="3" y="5" width="18" height="16" rx="2" /><path
									d="M8 3v4M16 3v4M3 11h18"
								/></svg
							>
							Joined {joined}
						</span>
						<span>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								aria-hidden="true"
								><circle cx="9" cy="8" r="3" /><path d="M2 20c0-3 2.5-5 5-5s5 2 5 5" /><circle
									cx="17"
									cy="9"
									r="2.5"
								/><path d="M14 20c0-2 1.5-3.5 3.5-3.5S22 18 22 20" /></svg
							>
							{data.friends ?? 0} friends
						</span>
					</div>

					<a class="pf-xp" href="/xp" aria-label="Your XP">
						<div class="pf-xp-row">
							<span class="pf-xp-level">Level {xp.level}</span>
							<span class="pf-xp-value">{intoLabel} / {needLabel} XP</span>
						</div>
						<div class="pf-bar"><div class="pf-bar-fill" style="width:{pct}%"></div></div>
						<span class="pf-xp-more">XP details and daily limits</span>
					</a>
				</div>
			</div>

			<dl class="pf-stats">
				{#each stats as stat}
					<div>
						<dd>{stat.value}</dd>
						<dt>{stat.label}</dt>
					</div>
				{/each}
			</dl>
		</div>

		<section class="border-b border-white/5" aria-labelledby="watchlist-heading">
			<div class="flex flex-col gap-4 pt-9">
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
					<span class="text-sm text-gray-400"
						><span class="font-bold text-white tabular-nums">{items.length}</span> anime</span
					>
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

			<div class="pt-9 pb-8">
				{#if data.watchlistPrivate}
					<div class="pf-empty">
						<div class="pf-empty-icon is-private">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="1.6"
								aria-hidden="true"
								><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" /></svg
							>
						</div>
						<h3>Private Watchlist</h3>
						<p>This user has set their watchlist to private.</p>
					</div>
				{:else if items.length}
					{#if visible.length}
						<div
							class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
						>
							{#each visible as anime, __key (anime.anime_id + ':' + __key)}
								<div
									class="group relative mb-6 animate-fade-in-up transition-transform duration-200 hover:-translate-y-1"
								>
									<AnimeCard {anime} />
								</div>
							{/each}
						</div>
					{:else}
						<div class="pf-empty">
							<h3>No Anime Found</h3>
							<p>Nothing in {tab}.</p>
						</div>
					{/if}
				{:else}
					<div class="pf-empty">
						<div class="pf-empty-icon">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="1.6"
								aria-hidden="true"
								><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 9h8M8 13h5" /></svg
							>
						</div>
						<h3>No Anime Found</h3>
						<p>This user has not added anything to their watchlist.</p>
					</div>
				{/if}
			</div>
		</section>
	</div>
</div>

<StatsCard bind:open={cardOpen} username={user?.username ?? ''} level={xp.level} {metrics} />

<style>
	.pf {
		position: relative;
		padding-bottom: 2.5rem;
	}
	.pf-banner {
		position: relative;
		margin-top: -4rem;
		height: 208px;
		overflow: hidden;
		background: #070707;
	}
	@media (min-width: 640px) {
		.pf-banner {
			height: 256px;
		}
	}
	@media (min-width: 768px) {
		.pf-banner {
			height: 320px;
		}
	}
	@media (min-width: 1024px) {
		.pf-banner {
			height: 384px;
		}
	}
	/* Two discrete light fields, sized and placed as the reference has them: a primary
	 * circle off the top-left corner and an indigo one off the top-right. */
	.pf-banner::before {
		content: '';
		position: absolute;
		top: -6rem;
		left: -4rem;
		width: 32rem;
		height: 28rem;
		border-radius: 9999px;
		background: radial-gradient(
			circle,
			color-mix(in oklab, var(--primary) 60%, transparent) 0%,
			transparent 70%
		);
		filter: blur(90px);
		opacity: 0.3;
		pointer-events: none;
	}
	.pf-glow {
		position: absolute;
		top: -7rem;
		right: 0;
		width: 34rem;
		height: 30rem;
		border-radius: 9999px;
		background: radial-gradient(
			circle,
			rgb(99 102 241 / 0.6) 0%,
			rgb(139 92 246 / 0.2) 40%,
			transparent 70%
		);
		filter: blur(100px);
		opacity: 0.25;
		pointer-events: none;
	}
	.pf-banner::after {
		content: '';
		position: absolute;
		inset: 0;
		background-image:
			radial-gradient(rgb(255 255 255 / 0.12) 1px, transparent 1px),
			radial-gradient(ellipse 70% 60% at 50% 35%, transparent 25%, rgb(7 7 7 / 0.92) 100%),
			linear-gradient(to bottom, transparent 40%, #070707 100%);
		background-size:
			20px 20px,
			100% 100%,
			100% 100%;
		opacity: 0.4;
		pointer-events: none;
	}
	.pf-wrap {
		position: relative;
		max-width: 1280px;
		margin: -60px auto 0;
		padding: 0 1rem;
	}
	.pf-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 2rem;
	}
	.pf-id {
		display: flex;
		gap: 1.25rem;
		min-width: 0;
	}
	.pf-avatar {
		position: relative;
		flex: none;
		width: 96px;
		height: 96px;
		border: 4px solid #070707;
		border-radius: 50%;
		background: #18181b;
		box-shadow:
			0 0 0 1px rgb(255 255 255 / 0.08),
			0 0 32px 4px color-mix(in oklab, var(--primary) 28%, transparent);
	}
	.pf-avatar::after {
		content: '';
		position: absolute;
		inset: -10px;
		border-radius: 50%;
		background: radial-gradient(
			closest-side,
			color-mix(in oklab, var(--primary) 22%, transparent),
			transparent 78%
		);
		pointer-events: none;
		animation: pf-pulse 6s ease-in-out infinite;
	}
	@keyframes pf-pulse {
		50% {
			opacity: 0.45;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pf-avatar::after {
			animation: none;
		}
	}
	@media (min-width: 640px) {
		.pf-avatar {
			width: 112px;
			height: 112px;
		}
	}
	@media (min-width: 1024px) {
		.pf-avatar {
			width: 144px;
			height: 144px;
		}
	}
	.pf-avatar img {
		width: 100%;
		height: 100%;
		border-radius: 50%;
		object-fit: cover;
		display: block;
	}
	.pf-lv {
		position: absolute;
		bottom: -8px;
		left: 50%;
		transform: translateX(-50%);
		width: 38px;
		height: auto;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		transition:
			transform 0.3s ease,
			filter 0.3s ease;
	}
	.pf-lv:hover {
		transform: translateX(-50%) scale(1.03);
		filter: brightness(1.15);
	}
	.pf-lv:active {
		transform: translateX(-50%) scale(0.98);
	}
	.pf-crest {
		display: block;
		width: 38px;
		height: 44px;
		filter: drop-shadow(0 4px 12px rgb(0 0 0 / 0.9)) drop-shadow(0 0 6px rgb(6 182 212 / 0.4));
	}
	.pf-lv-face {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding-top: 2px;
		pointer-events: none;
		user-select: none;
	}
	.pf-lv-label {
		font-size: 7px;
		font-weight: 900;
		line-height: 1;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: #06b6d4;
		filter: drop-shadow(0 0 6px #06b6d4);
	}
	.pf-lv-num {
		font-size: 11px;
		font-weight: 900;
		line-height: 1.15;
		color: #fff;
		font-variant-numeric: tabular-nums;
		filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.35));
	}
	.pf-meta {
		min-width: 0;
		padding-top: 0;
	}
	.pf-name-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.pf-name {
		margin: 0;
		font-size: 30px;
		line-height: 1.15;
		font-weight: 800;
		letter-spacing: -0.025em;
		filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.9));
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pf-icons {
		display: flex;
		align-items: center;
		gap: 2px;
		color: #71717a;
	}
	.pf-icons a,
	.pf-icons button {
		display: grid;
		place-items: center;
		padding: 4px;
		border: 0;
		background: none;
		color: inherit;
		cursor: pointer;
		border-radius: 4px;
	}
	.pf-icons svg {
		width: 14px;
		height: 14px;
	}
	.pf-icons a:hover,
	.pf-icons button:hover {
		color: #e4e4e7;
	}
	.pf-handle {
		margin: 2px 0 0;
		font-size: 14px;
		font-weight: 600;
		color: #e4e4e7;
	}
	.pf-facts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 1rem;
		margin-top: 0.5rem;
		font-size: 11px;
		color: #71717a;
	}
	.pf-facts span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.pf-facts svg {
		width: 12px;
		height: 12px;
	}
	.pf-xp {
		margin-top: 0.75rem;
		width: 220px;
		max-width: 100%;
	}
	.pf-xp-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
		font-size: 10px;
	}
	.pf-xp-level {
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: #d4d4d8;
	}
	.pf-xp-value {
		color: #71717a;
		font-variant-numeric: tabular-nums;
	}
	.pf-bar {
		margin-top: 6px;
		height: 3px;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.1);
		overflow: hidden;
	}
	.pf-bar-fill {
		height: 100%;
		border-radius: 999px;
		background: var(--primary);
		transition: width 0.5s cubic-bezier(0.2, 0.9, 0.24, 1);
	}
	.pf-options {
		position: relative;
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
	.pf-xp-more {
		display: block;
		margin-top: 6px;
		font-size: 0.7rem;
		color: #8b929e;
		text-align: right;
	}
	.pf-stats {
		display: flex;
		flex: none;
		align-self: flex-end;
		gap: 3rem;
		margin: 0;
		padding-top: 0;
	}
	.pf-stats div {
		min-width: 0;
		text-align: center;
	}
	.pf-stats dd {
		margin: 0;
		font-size: 30px;
		line-height: 1;
		font-weight: 700;
		color: #fff;
	}
	.pf-stats dt {
		margin-top: 8px;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.5px;
		text-transform: uppercase;
		color: #d4d4d8;
		filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.9));
	}
	.pf-panel {
		margin-top: 2.5rem;
		border: 1px solid rgb(255 255 255 / 0.06);
		border-radius: 12px;
		background: #070707;
		padding-bottom: 2.5rem;
	}
	.pf-panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
	}
	.pf-panel-head h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-size: 15px;
		font-weight: 700;
		color: #fff;
	}
	.pf-panel-head h2 svg {
		width: 16px;
		height: 16px;
		color: var(--primary);
	}
	.pf-panel-head > span {
		font-size: 13px;
		color: #71717a;
	}
	.pf-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 6rem 1.5rem 1rem;
		text-align: center;
	}
	.pf-empty-icon {
		display: grid;
		place-items: center;
		width: 68px;
		height: 68px;
		border-radius: 16px;
		border: 1px solid rgb(255 255 255 / 0.1);
		background: rgb(255 255 255 / 0.02);
		color: #52525b;
	}
	.pf-empty-icon.is-private {
		border-color: color-mix(in oklab, var(--primary) 40%, transparent);
		background: color-mix(in oklab, var(--primary) 5%, transparent);
		color: var(--primary);
	}
	.pf-empty-icon svg {
		width: 28px;
		height: 28px;
	}
	.pf-empty h3 {
		margin: 1rem 0 0;
		font-size: 16px;
		font-weight: 700;
		color: #fff;
	}
	.pf-empty p {
		margin: 0.5rem 0 0;
		max-width: 210px;
		font-size: 13px;
		line-height: 1.6;
		color: #71717a;
	}
	.pf-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1rem;
		padding: 0.5rem 1.25rem 0;
	}
	@media (min-width: 640px) {
		.pf-wrap {
			margin-top: -64px;
			padding: 0 1.5rem;
		}
		.pf-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.pf-stats {
			gap: 3rem;
		}
	}
	@media (min-width: 1024px) {
		.pf-wrap {
			margin-top: -78px;
			padding: 0 2rem;
		}
		.pf-grid {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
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
	@media (prefers-reduced-motion: reduce) {
		.pf-bar-fill {
			transition: none;
		}
	}
</style>
