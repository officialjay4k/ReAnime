<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { session } from '$lib/stores/session.svelte';
	import '$lib/vendor/XpPage.css';

	const data = $derived(page.data as any);
	const xp = $derived<any>(data?.xp ?? null);
	const username = $derived(session.user?.username ?? '');

	const level = $derived(
		xp?.level ?? { level: 1, xp: 0, xpIntoLevel: 0, xpLevelCost: 1, bestStreak: 0, streakDays: 0 }
	);
	const tier = $derived<any>(xp?.tier ?? { id: 'basic', label: 'Basic', colorHex: '#a3e635' });
	const rules = $derived<any>(xp?.rules ?? {});
	const today = $derived<any>(xp?.today ?? {});
	const totals = $derived<any>(
		xp?.totals ?? { total: 0, bestDay: 0, daysEarned: 0, ofDays: 30, earnedToday: 0 }
	);
	const selenite = $derived<any>(xp?.selenite ?? { available: 0 });
	const days = $derived<any[]>(xp?.days ?? []);
	const history = $derived<any[]>(xp?.history ?? []);

	const pct = $derived(
		Math.max(
			0,
			Math.min(100, Math.round((level.xpIntoLevel / Math.max(1, level.xpLevelCost)) * 100))
		)
	);

	const n = (value: number) => (value ?? 0).toLocaleString('en-US');

	const episodeXp = $derived((rules.episodeFull ?? 10) * (rules.displayMultiplier ?? 100));
	const extraXp = $derived((rules.episodeDiminished ?? 2) * (rules.displayMultiplier ?? 100));
	const completionXp = $derived((rules.completion ?? 50) * (rules.displayMultiplier ?? 100));
	const socialXp = $derived((rules.social ?? 5) * (rules.displayMultiplier ?? 100));
	const socialCap = $derived((rules.socialCapPerDay ?? 20) * (rules.displayMultiplier ?? 100));
	const streakXp = $derived((rules.streakBase ?? 20) * (rules.displayMultiplier ?? 100));
	const streakNext = $derived(
		((rules.streakBase ?? 20) + (rules.streakStep ?? 5)) * (rules.displayMultiplier ?? 100)
	);

	const resetIn = $derived.by(() => {
		const at = today.resetAt ? Date.parse(today.resetAt) : NaN;
		if (!Number.isFinite(at)) return '';
		const mins = Math.max(0, Math.round((at - Date.now()) / 60000));
		return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
	});

	const dayTotal = (row: any) =>
		row.episodes * episodeXp +
		Math.max(0, row.episodes - (rules.episodesFullPerDay ?? 8)) * (extraXp - episodeXp) +
		row.completions * completionXp +
		row.social * socialXp +
		row.streak;
	const chartMax = $derived(Math.max(1000, ...days.map((row) => dayTotal(row))));
	const heightOf = (value: number) => Math.min(100, (value / chartMax) * 100);

	const segments = (row: any) => {
		const list = [
			{
				key: 'episodes',
				color: '#65a30d',
				value: Math.min(row.episodes, rules.episodesFullPerDay ?? 8) * episodeXp
			},
			{
				key: 'extra',
				color: '#65a30d',
				value: Math.max(0, row.episodes - (rules.episodesFullPerDay ?? 8)) * extraXp
			},
			{
				key: 'completions',
				color: '#3987e5',
				value: Math.min(row.completions, rules.completionsPerDay ?? 2) * completionXp
			},
			{ key: 'streak', color: '#d95926', value: row.streak },
			{
				key: 'social',
				color: '#9085e9',
				value: Math.min(row.social, rules.socialCapPerDay ?? 20) * socialXp
			}
		];
		return list.filter((s) => s.value > 0);
	};

	const labelFor = (row: any, index: number) => {
		if (index === days.length - 1) return 'Today';
		if (index === days.length - 2) return 'Yesterday';
		return new Date(`${row.day}T12:00:00Z`).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
	};

	let hover = $state<number | null>(null);

	const axis = $derived.by(() => {
		if (!days.length) return ['', '', 'Today'];
		const first = days[0].day;
		const mid = days[Math.floor(days.length / 2)].day;
		const fmt = (d: string) =>
			new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
				month: 'short',
				day: 'numeric',
				timeZone: 'UTC'
			});
		return [fmt(first), fmt(mid), 'Today'];
	});

	type Line = {
		time: string;
		reason: string;
		delta: number;
		title: string;
		sub?: { text: string; href?: string };
		xp: number;
		sel: number;
		note?: string;
	};

	const lines: Line[] = $derived.by(() => {
		const perDayEpisodeIndex = new Map<string, number>();
		const out: Line[] = [];
		for (const row of [...history].reverse()) {
			const day = String(row.time).slice(0, 10);
			if (row.reason === 'aura_watchlist_add') {
				out.push({
					time: row.time,
					reason: row.reason,
					delta: row.delta,
					title: 'Added to watchlist',
					sub: row.anime ? { text: row.anime.title, href: `/anime/${row.anime.slug}` } : undefined,
					xp: 0,
					sel: 1
				});
			} else if (row.reason === 'social_xp') {
				out.push({
					time: row.time,
					reason: row.reason,
					delta: 0,
					title: 'Comment posted',
					xp: socialXp,
					sel: 1
				});
			} else {
				const index = (perDayEpisodeIndex.get(day) ?? 0) + 1;
				perDayEpisodeIndex.set(day, index);
				out.push({
					time: row.time,
					reason: row.reason,
					delta: 0,
					title: row.episode ? `Episode ${row.episode}` : 'Episode watched',
					sub: row.anime ? { text: row.anime.title, href: `/anime/${row.anime.slug}` } : undefined,
					xp: index <= (rules.episodesFullPerDay ?? 8) ? episodeXp : extraXp,
					sel: 0
				});
			}
		}
		return out.reverse();
	});

	const groups = $derived.by(() => {
		const map = new Map<string, Line[]>();
		for (const line of lines) {
			const day = String(line.time).slice(0, 10);
			if (!map.has(day)) map.set(day, []);
			map.get(day)!.push(line);
		}
		return [...map.entries()]
			.sort((a, b) => (a[0] < b[0] ? 1 : -1))
			.map(([day, rows]) => ({
				day,
				label:
					day === today.day
						? 'Today'
						: day ===
							  new Date(Date.parse(`${today.day}T00:00:00Z`) - 86_400_000)
									.toISOString()
									.slice(0, 10)
							? 'Yesterday'
							: new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
									weekday: 'short',
									month: 'short',
									day: 'numeric',
									timeZone: 'UTC'
								}),
				xp: rows.reduce((sum, r) => sum + r.xp, 0),
				sel: rows.reduce((sum, r) => sum + r.sel, 0),
				rows
			}));
	});

	const timeOf = (iso: string) => String(iso).slice(11, 16);
</script>

<div class="relative sb-bleed-bg -mt-16 min-h-screen bg-[#06070a] pt-16 text-gray-100">
	{#if !session.user}
		<header class="xp-hero" style="--tier: #a3e635">
			<div class="relative mx-auto max-w-5xl px-4 pt-5 pb-6 sm:px-6 md:px-8">
				<div class="xp-head">
					<div class="min-w-0">
						<h1 class="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Your XP</h1>
						<p class="mt-1 text-sm text-gray-400">
							What you earned, what didn't count and why, and how much is left today.
						</p>
					</div>
				</div>
			</div>
		</header>
		<main class="mx-auto max-w-5xl px-4 pb-16 sm:px-6 md:px-8">
			<div class="xp-state">
				<h2>Sign in to see your XP</h2>
				<p>Your level, today's limits and everything you've earned live here.</p>
				<button type="button" class="xp-btn" onclick={() => goto('/?auth=login')}>Sign in</button>
			</div>
		</main>
	{:else}
		<header class="xp-hero" style="--tier: {tier.colorHex}">
			<div class="relative mx-auto max-w-5xl px-4 pt-5 pb-6 sm:px-6 md:px-8">
				<a href={username ? `/@${username}` : '/profile'} class="xp-back">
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
						class="h-4 w-4"><path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path></svg
					>
					Profile
				</a>
				<div class="xp-head">
					<div class="min-w-0">
						<h1 class="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Your XP</h1>
						<p class="mt-1 text-sm text-gray-400">
							What you earned, what didn't count and why, and how much is left today.
						</p>
					</div>
					<div class="xp-level">
						<div class="xp-level-row">
							<span class="xp-level-num"
								>Level {level.level} <span class="xp-level-tier">{tier.label}</span></span
							>
							<span class="xp-level-xp"
								>{n(level.xpIntoLevel)}
								<span class="text-gray-600">/ {n(level.xpLevelCost)} XP</span></span
							>
						</div>
						<div class="xp-level-track">
							<div class="h-full rounded-sm progress-{tier.id}" style="width: {pct}%"></div>
						</div>
						<p class="xp-level-total">{n(level.xp)} XP earned in total</p>
						<a href="/shop" class="xp-sel-row" title="Spend it in the Shop">
							<span class="xp-sel-label">
								<svg viewBox="0 0 16 16" class="xp-sel-mark" aria-hidden="true"
									><path
										d="M9.6 1.8a6.2 6.2 0 1 0 4.6 10.6A5.1 5.1 0 0 1 9.6 1.8Z"
										fill="currentColor"
									></path><path
										d="M12.4 1.6l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55Z"
										fill="currentColor"
										opacity="0.9"
									></path></svg
								>Selenite
							</span>
							<span class="xp-sel-val"
								>{n(selenite.available)} <span class="text-gray-600">to spend</span></span
							>
						</a>
					</div>
				</div>
			</div>
		</header>

		<div class="mx-auto max-w-5xl px-4 pb-16 sm:px-6 md:px-8">
			<section class="xp-card mt-5">
				<div class="xp-card-head xp-today-head">
					<div>
						<h2>Today</h2>
						<p><b class="text-white">+{n(totals.earnedToday)} XP</b> so far</p>
					</div>
					<div class="xp-reset">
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
							class="h-3.5 w-3.5"
							><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg
						>
						<span>Limits reset in <b>{resetIn}</b> (00:00 UTC)</span>
					</div>
				</div>
				<div class="xp-meters">
					<div class="xp-meter">
						<div class="xp-meter-row">
							<span class="xp-meter-label">Episodes at full value</span>
							<span class="xp-meter-value">{today.episodes} / {rules.episodesFullPerDay ?? 8}</span>
						</div>
						<div class="xp-meter-track">
							<div
								class="xp-meter-fill"
								style="width: {Math.min(
									100,
									(today.episodes / (rules.episodesFullPerDay ?? 8)) * 100
								)}%; background: #65a30d"
							></div>
						</div>
						<p class="xp-meter-note">{n(episodeXp)} XP each</p>
					</div>
					<div class="xp-meter">
						<div class="xp-meter-row">
							<span class="xp-meter-label">Extra episodes</span>
							<span class="xp-meter-value"
								>{Math.max(0, today.episodes - (rules.episodesFullPerDay ?? 8))} / {(rules.episodesMaxPerDay ??
									40) - (rules.episodesFullPerDay ?? 8)}</span
							>
						</div>
						<div class="xp-meter-track">
							<div
								class="xp-meter-fill"
								style="width: {Math.min(
									100,
									(Math.max(0, today.episodes - (rules.episodesFullPerDay ?? 8)) /
										Math.max(
											1,
											(rules.episodesMaxPerDay ?? 40) - (rules.episodesFullPerDay ?? 8)
										)) *
										100
								)}%; background: #65a30d"
							></div>
						</div>
						<p class="xp-meter-note">
							{n(extraXp)} XP each, nothing after episode {rules.episodesMaxPerDay ?? 40}
						</p>
					</div>
					<div class="xp-meter">
						<div class="xp-meter-row">
							<span class="xp-meter-label">Finished series</span>
							<span class="xp-meter-value"
								>{today.completions} / {rules.completionsPerDay ?? 2}</span
							>
						</div>
						<div class="xp-meter-track">
							<div
								class="xp-meter-fill"
								style="width: {Math.min(
									100,
									(today.completions / (rules.completionsPerDay ?? 2)) * 100
								)}%; background: #3987e5"
							></div>
						</div>
						<p class="xp-meter-note">{n(completionXp)} XP each</p>
					</div>
					<div class="xp-meter">
						<div class="xp-meter-row">
							<span class="xp-meter-label">Comments, posts and ratings</span>
							<span class="xp-meter-value">{n(today.social * socialXp)} / {n(socialCap)} XP</span>
						</div>
						<div class="xp-meter-track">
							<div
								class="xp-meter-fill"
								style="width: {Math.min(
									100,
									(today.social / (rules.socialCapPerDay ?? 20)) * 100
								)}%; background: #9085e9"
							></div>
						</div>
						<p class="xp-meter-note">
							{n(socialXp)} XP each, {n(
								(rules.socialPostComment ?? 1) * (rules.displayMultiplier ?? 100)
							)} for a comment on a community post. Comments need {rules.minCommentChars ?? 20}+
							characters. Doubles at level {rules.socialBoostLevel ?? 80}, up to {n(
								(rules.socialBoostCapPerDay ?? 40) * (rules.displayMultiplier ?? 100)
							)} XP a day
						</p>
					</div>
					<div class="xp-meter xp-streak">
						<div class="xp-meter-row">
							<span class="xp-meter-label">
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
									class="h-3.5 w-3.5"
									style="color: #d95926"
									><path
										d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
									></path></svg
								>
								Streak, day {Math.max(1, today.streakDays ?? 1)}
							</span>
							<span class="xp-meter-value">+{n(today.streakBonus ?? streakXp)} XP</span>
						</div>
						<p class="xp-meter-note">
							Watch an episode today to collect it. Tomorrow pays +{n(streakNext)}. Best streak {today.bestStreak ??
								0} days.
						</p>
					</div>
				</div>
			</section>

			<section class="xp-card mt-4">
				<div class="xp-card-head">
					<h2>Last 30 days</h2>
					<p>Daily XP by source. Days run on UTC, the same clock as the limits.</p>
				</div>
				<div class="xp-figures">
					<div><span>Total</span> <b>{n(totals.total)} XP</b></div>
					<div><span>Best day</span> <b>{totals.bestDay ? `${n(totals.bestDay)} XP` : '-'}</b></div>
					<div>
						<span>Days you earned</span>
						<b>{totals.daysEarned} of {totals.ofDays ?? days.length}</b>
					</div>
				</div>
				<ul class="xp-legend">
					<li><i style="background: #65a30d"></i>Episodes</li>
					<li><i style="background: #3987e5"></i>Finished series</li>
					<li><i style="background: #d95926"></i>Streak bonus</li>
					<li><i style="background: #9085e9"></i>Social</li>
				</ul>
				<div class="xp-chart" role="group" aria-label="Daily XP for the last 30 days">
					<div class="xp-grid" aria-hidden="true">
						<div class="xp-gridline" style="bottom: 100%">
							<span>{n(chartMax) === '1,000' ? '1k' : n(chartMax)}</span>
						</div>
						<div class="xp-gridline" style="bottom: 50%">
							<span>{n(Math.round(chartMax / 2))}</span>
						</div>
						<div class="xp-gridline" style="bottom: 0%"><span>0</span></div>
					</div>
					<div class="xp-bars">
						{#each days as row, index (row.day)}
							{@const total = dayTotal(row)}
							{@const segs = segments(row)}
							<button
								type="button"
								class="xp-col"
								class:is-dim={hover !== null && hover !== index}
								aria-label="{labelFor(row, index)}: {n(total)} XP"
								onmouseenter={() => (hover = index)}
								onmouseleave={() => (hover = null)}
								onfocus={() => (hover = index)}
								onblur={() => (hover = null)}
							>
								{#if total > 0}
									<span class="xp-stack" style="height: {heightOf(total)}%">
										{#each segs as seg (seg.key)}
											<span
												class="xp-seg"
												style="background: {seg.color}; height: {(seg.value / total) * 100}%"
											></span>
										{/each}
									</span>
								{/if}
								{#if hover === index}
									<span
										class="xp-tip"
										class:edge-left={index < 3}
										class:edge-right={index > days.length - 4}
									>
										<span class="xp-tip-day">{labelFor(row, index)}</span>
										<span class="xp-tip-total">{n(total)} XP</span>
										{#each segs as seg (seg.key)}
											<span class="xp-tip-line"
												><i style="background: {seg.color}"></i>{seg.key === 'extra'
													? 'Extra episodes'
													: seg.key === 'episodes'
														? 'Episodes'
														: seg.key === 'completions'
															? 'Finished series'
															: seg.key === 'streak'
																? 'Streak bonus'
																: 'Social'}<b>{n(seg.value)}</b></span
											>
										{/each}
										{#if row.skipped}
											<span class="xp-tip-skip"
												>{row.skipped} episode{row.skipped === 1 ? '' : 's'} skipped</span
											>
										{/if}
									</span>
								{/if}
							</button>
						{/each}
					</div>
				</div>
				<div class="xp-axis" aria-hidden="true">
					<span>{axis[0]}</span> <span>{axis[1]}</span> <span>{axis[2]}</span>
				</div>
			</section>

			<section class="xp-card mt-4">
				<div class="xp-card-head">
					<h2>History</h2>
					<p>Every award and every miss, newest first. Times are UTC.</p>
				</div>
				{#if groups.length}
					<div class="xp-days">
						{#each groups as group (group.day)}
							<div class="xp-day">
								<div class="xp-day-head">
									<span>{group.label}</span>
									<span class="xp-day-total"
										>+{n(group.xp)} XP{#if group.sel}<span class="xp-day-sel"
												>· +{group.sel} Selenite</span
											>{/if}</span
									>
								</div>
								<ul class="xp-lines">
									{#each group.rows as line (line.time + line.reason + line.title)}
										<li class="xp-line" class:is-skip={line.xp === 0 && line.sel === 0}>
											<span class="xp-line-time">{timeOf(line.time)}</span>
											<i
												class="xp-line-mark"
												class:is-hollow={line.xp === 0 && line.sel === 0}
												style={line.sel
													? 'background: #d4b35a'
													: line.xp
														? 'background: #65a30d'
														: ''}
											></i>
											<div class="xp-line-body">
												<p class="xp-line-title">
													{line.title}
													{#if line.sub}
														<span class="xp-line-sub"
															>· {#if line.sub.href}<a href={line.sub.href}>{line.sub.text}</a
																>{:else}{line.sub.text}{/if}</span
														>
													{/if}
												</p>
											</div>
											{#if line.sel}
												<span class="xp-line-amount is-sel">
													<svg viewBox="0 0 16 16" class="xp-sel-mark" aria-hidden="true"
														><path
															d="M9.6 1.8a6.2 6.2 0 1 0 4.6 10.6A5.1 5.1 0 0 1 9.6 1.8Z"
															fill="currentColor"
														></path><path
															d="M12.4 1.6l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55Z"
															fill="currentColor"
															opacity="0.9"
														></path></svg
													>+{line.sel}
												</span>
											{:else if line.xp}
												<span class="xp-line-amount">+{n(line.xp)} XP</span>
											{:else}
												<span class="xp-line-amount">No XP</span>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
						{/each}
					</div>
					<p class="xp-end">That's everything. History is kept for 90 days.</p>
				{:else}
					<p class="xp-empty">
						Nothing yet. Watch an episode, post a comment or add something to your watchlist and it
						shows up here.
					</p>
				{/if}
			</section>

			<section class="xp-card mt-4">
				<div class="xp-card-head">
					<h2>How XP works</h2>
					<p>
						The full rundown is in the <a href="/guides/level-system" class="xp-link">level guide</a
						>.
					</p>
				</div>
				<dl class="xp-rules">
					<div>
						<dt>Episode, first {rules.episodesFullPerDay ?? 8} each day</dt>
						<dd>{n(episodeXp)} XP</dd>
					</div>
					<div>
						<dt>
							Episodes {(rules.episodesFullPerDay ?? 8) + 1} to {rules.episodesMaxPerDay ?? 40}
						</dt>
						<dd>{n(extraXp)} XP</dd>
					</div>
					<div>
						<dt>Finished series, up to {rules.completionsPerDay ?? 2} a day</dt>
						<dd>{n(completionXp)} XP</dd>
					</div>
					<div>
						<dt>Comment, post or rating, up to {n(socialCap)} XP a day</dt>
						<dd>{n(socialXp)} XP</dd>
					</div>
					<div>
						<dt>Comment on a community post, from the same daily {n(socialCap)}</dt>
						<dd>{n((rules.socialPostComment ?? 1) * (rules.displayMultiplier ?? 100))} XP</dd>
					</div>
					<div>
						<dt>
							From level {rules.socialBoostLevel ?? 80}: comments, posts and ratings pay double, up
							to {n((rules.socialBoostCapPerDay ?? 40) * (rules.displayMultiplier ?? 100))} XP a day
						</dt>
						<dd>x{rules.socialBoost ?? 2}</dd>
					</div>
					<div>
						<dt>
							Chat, from level {rules.chatMinLevel ?? 80}: your first message that says something in
							each {rules.chatWindowHours ?? 6} hours
						</dt>
						<dd>{n((rules.chat ?? 1) * (rules.displayMultiplier ?? 100))} XP</dd>
					</div>
					<div>
						<dt>
							Daily streak bonus, +{n((rules.streakStep ?? 5) * (rules.displayMultiplier ?? 100))} per
							day in a row
						</dt>
						<dd>
							{n(streakXp)} to {n((rules.streakMax ?? 50) * (rules.displayMultiplier ?? 100))} XP
						</dd>
					</div>
					<div>
						<dt>Selenite: a comment, or a like or vote someone gives your post or comment</dt>
						<dd>1 Selenite</dd>
					</div>
					<div>
						<dt>Selenite: a community post</dt>
						<dd>2 Selenite</dd>
					</div>
					<div>
						<dt>
							Selenite: adding to your watchlist, first {rules.watchlistSelenitePerDay ?? 10} a day
						</dt>
						<dd>1 Selenite</dd>
					</div>
					<div>
						<dt>Selenite: rating an anime, first {rules.ratingSelenitePerDay ?? 10} a day</dt>
						<dd>1 Selenite</dd>
					</div>
				</dl>
				<ul class="xp-musts">
					<li>
						An episode counts once you reach its last 20% and at least {Math.round(
							(rules.watchedFraction ?? 0.5) * 100
						)}% of it has actually played. Skipping the opening and ending is fine.
					</li>
					<li>
						Episodes under {Math.round((rules.minEpisodeSecs ?? 240) / 60)} minutes don't earn XP, and
						each episode pays once, ever. Rewatches don't.
					</li>
					<li>
						Two paid episodes need at least {Math.round((rules.episodeMinGapSecs ?? 180) / 60)} minutes
						between them.
					</li>
					<li>Watch2Gether rooms count the same as watching alone.</li>
					<li>
						Selenite is the spendable side of your aura: it never lowers your level or your place on
						the aura leaderboard, and you spend it on frames in the <a href="/shop" class="xp-link"
							>Shop</a
						>. Dislikes and downvotes do not take it away.
					</li>
				</ul>
			</section>
		</div>
	{/if}
</div>
