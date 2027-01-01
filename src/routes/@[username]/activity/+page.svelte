<script lang="ts">
        import { DEFAULT_AVATAR } from '$lib/avatar';
        import '$lib/styles/activity.css';
        import Heat from '$lib/components/activity/Heat.svelte';
        import Punchcard from '$lib/components/activity/Punchcard.svelte';
        import StatusDonut from '$lib/components/activity/StatusDonut.svelte';
        import WatchTimeBars from '$lib/components/activity/WatchTimeBars.svelte';
        import ActivityTrace from '$lib/components/activity/ActivityTrace.svelte';
        import { FOLDER_COLOUR, FOLDER_VERB, KIND_VERB, MONTHS } from '$lib/activity';
        import type { PageData } from './$types';
        import type { FeedDay, FeedItem } from '$lib/activity';

        type Range = '30d' | '90d' | '1y' | 'all';

        let { data }: { data: PageData } = $props();

        const activity = $derived(data.activity);
        const header = $derived(activity.header);
        const user = $derived(data.user);

        let range = $state<Range>('30d');
        const view = $derived(activity.ranges[range]);

        const RANGES: { id: Range; label: string }[] = [
                { id: '30d', label: '30 days' },
                { id: '90d', label: '90 days' },
                { id: '1y', label: '1 year' },
                { id: 'all', label: 'All time' }
        ];

        const nf = new Intl.NumberFormat('en-US');
        const xpInto = $derived(nf.format(header.into * 100));
        const xpNeed = $derived(nf.format(header.need * 100));
        const xpPct = $derived(
                header.need ? Math.min(100, Math.round((header.into / header.need) * 100)) : 100
        );

        let days = $state<FeedDay[]>(data.activity.feed.days);
        let hasMore = $state(data.activity.feed.hasMore);
        let loading = $state(false);

        const lastTime = () => {
                const all = days.flatMap((day) => day.items);
                return all.length ? all[all.length - 1].iso : '';
        };

        async function loadMore() {
                if (loading || !hasMore) return;
                loading = true;
                try {
                        const res = await fetch(
                                `/api/v1/public/${encodeURIComponent(user.username)}/activity?limit=10&before=${encodeURIComponent(lastTime())}`
                        );
                        if (!res.ok) throw new Error(String(res.status));
                        const body = (await res.json()) as {
                                items: {
                                        kind: string;
                                        time: string;
                                        link: string | null;
                                        folder?: string;
                                        anime: { title: string; cover: string } | null;
                                }[];
                                has_more: boolean;
                        };
                        const incoming: FeedItem[] = body.items.map((item) => {
                                const at = new Date(item.time);
                                return {
                                        time: `${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')}`,
                                        iso: item.time,
                                        verb:
                                                item.kind === 'list'
                                                        ? (FOLDER_VERB[item.folder ?? ''] ?? 'Updated')
                                                        : (KIND_VERB[item.kind] ?? 'Updated'),
                                        colour:
                                                item.kind === 'episode'
                                                        ? 'var(--primary)'
                                                        : (FOLDER_COLOUR[item.folder ?? ''] ?? '#a1a1aa'),
                                        href: item.link ?? '/',
                                        title: item.anime?.title ?? '',
                                        cover: item.anime?.cover ?? ''
                                };
                        });
                        const merged = days.map((day) => ({ ...day, items: [...day.items] }));
                        for (const item of incoming) {
                                const date = new Date(item.iso);
                                const label = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
                                const bucket = merged.find((day) => day.label === label);
                                if (bucket) bucket.items.push(item);
                                else merged.push({ label, items: [item] });
                        }
                        days = merged;
                        hasMore = body.has_more;
                } finally {
                        loading = false;
                }
        }
</script>

<svelte:head>
        <title>{user.displayName} · Activity · CloudHub</title>
        <meta
                name="description"
                content="Watch time, library, genres and recent activity for @{user.username}."
        />
</svelte:head>

<div class="relative sb-bleed-bg min-h-screen bg-[#06070a] text-gray-100">
        <header class="relative sb-bleed sb-bleed-bg -mt-16 w-full overflow-hidden bg-[#0a0b10] pt-16">
                <div class="sb-bleed-layer pointer-events-none absolute inset-0 z-0" aria-hidden="true">
                        <div
                                class="ac-hero-blur"
                                style="background-image: url('{user.banner || user.pfp || ''}')"
                        ></div>
                        <div
                                class="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/75 to-[#06070a]/40"
                        ></div>
                </div>
                <div class="relative z-10 mx-auto max-w-7xl px-4 pt-5 pb-4 sm:px-6 sm:pb-7 md:px-8">
                        <a href="/@{user.username}" class="ac-back">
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
                                        class="h-4 w-4"
                                >
                                        <path d="m12 19-7-7 7-7"></path>
                                        <path d="M19 12H5"></path>
                                </svg>
                                Profile
                        </a>
                        <div class="ac-id">
                                <div class="ac-avatar relative h-16 w-16 shrink-0 sm:h-20 sm:w-20">
                                        {#if user.pfp}
                                                <img
                                                        src={user.pfp}
                                                        alt=""
                                                        class="relative z-10 h-full w-full rounded-full border-2 border-[#06070a] object-cover"
                                                />
                                        {:else}
                                                <img
                                                        src={DEFAULT_AVATAR}
                                                        alt=""
                                                        class="relative z-10 h-full w-full rounded-full border-2 border-[#06070a] object-cover"
                                                />
                                        {/if}
                                </div>
                                <div class="ac-name min-w-0">
                                        <div class="flex min-w-0 flex-wrap items-center gap-2">
                                                <h1
                                                        class="truncate text-2xl font-extrabold tracking-tight sm:text-3xl tier-trophy-{user.tier}"
                                                >
                                                        {user.displayName}
                                                </h1>
                                                <div class="user-badges"></div>
                                        </div>
                                        <p class="mt-0.5 truncate text-sm text-gray-400">
                                                @{user.username}
                                                <span class="text-gray-500">· Activity</span>
                                        </p>
                                </div>
                                <div class="ac-level">
                                        <div class="ac-level-row">
                                                <span class="ac-level-num">Level {header.level}</span>
                                                <span class="ac-level-xp">
                                                        {xpInto}
                                                        <span class="text-gray-500">/ {xpNeed} XP</span>
                                                </span>
                                        </div>
                                        <div class="ac-level-track">
                                                <div
                                                        class="h-full rounded-sm progress-{user.tier}"
                                                        style="width: {xpPct}%"
                                                ></div>
                                        </div>
                                        <div class="ac-streak">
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
                                                        class="h-3.5 w-3.5 text-gray-600"
                                                >
                                                        <path
                                                                d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
                                                        ></path>
                                                </svg>
                                                <span>
                                                        {header.streak
                                                                ? `${header.streak} day streak`
                                                                : 'No streak running'}
                                                </span>
                                                <span class="text-gray-500">· best {header.bestStreak}</span>
                                        </div>
                                </div>
                        </div>
                </div>
        </header>

        <div class="mx-auto max-w-7xl px-4 pb-16 sm:px-6 md:px-8">
                <div class="ac-row has-side">
                        <section class="ac-card">
                                <div class="ac-heat is-wide">
                                        <div class="ac-card-head">
                                                <h2>Past year</h2>
                                                <p>{activity.year.summary}</p>
                                        </div>
                                        <Heat heat={activity.year} />
                                </div>
                                <div class="ac-heat is-narrow">
                                        <div class="ac-card-head">
                                                <h2>Past 6 months</h2>
                                                <p>{activity.half.summary}</p>
                                        </div>
                                        <Heat heat={activity.half} />
                                </div>
                                <div class="ac-heat-legend" aria-hidden="true">
                                        <span>Less</span>
                                        <i class="lv-0"></i>
                                        <i class="lv-1"></i>
                                        <i class="lv-2"></i>
                                        <i class="lv-3"></i>
                                        <i class="lv-4"></i>
                                        <span>More</span>
                                </div>
                        </section>

                        <section class="ac-card">
                                <div class="ac-card-head">
                                        <h2>Library</h2>
                                        <p>Where their list stands today</p>
                                </div>
                                <div class="ac-fill is-center">
                                        <StatusDonut
                                                total={activity.library.total}
                                                rows={activity.library.rows}
                                        />
                                </div>
                        </section>
                </div>

                <div class="ac-bar">
                        <nav class="ac-tabs" aria-label="Range">
                                {#each RANGES as option (option.id)}
                                        <button
                                                type="button"
                                                class="ac-tab"
                                                class:is-active={range === option.id}
                                                aria-pressed={range === option.id}
                                                onclick={() => (range = option.id)}
                                        >
                                                {option.label}
                                        </button>
                                {/each}
                        </nav>
                </div>
                {#if view.note}
                        <p class="ac-bar-note">{view.note}</p>
                {/if}
                <ul class="ac-tiles">
                        {#each view.tiles as tile (tile.label)}
                                <li class="ac-tile">
                                        <span class="ac-tile-head">
                                                <span class="ac-tile-label">{tile.label}</span>
                                                {#if tile.delta}
                                                        <span class="ac-tile-delta is-{tile.delta.dir}"
                                                                >{tile.delta.text}</span
                                                        >
                                                {/if}
                                        </span>
                                        <span class="ac-tile-value">
                                                {tile.value}
                                                {#if tile.unit}<span class="ac-tile-unit">{tile.unit}</span
                                                        >{/if}
                                        </span>
                                        {#if tile.sub}
                                                <span class="ac-tile-sub">{tile.sub}</span>
                                        {/if}
                                </li>
                        {/each}
                </ul>

                <div class="ac-row has-side">
                        <section class="ac-card">
                                <div class="ac-card-head">
                                        <h2>Watch time</h2>
                                        <p>Per month</p>
                                </div>
                                <div class="ac-fill">
                                        <WatchTimeBars
                                                n={activity.months.n}
                                                bars={activity.months.bars}
                                                yLabels={activity.months.yLabels}
                                                peak={activity.months.peak}
                                        />
                                </div>
                        </section>

                        <section class="ac-card">
                                <div class="ac-card-head">
                                        <h2>Top genres</h2>
                                        <p>By episodes watched</p>
                                </div>
                                {#if activity.genres.length}
                                        <ul class="ac-genres">
                                                {#each activity.genres as genre (genre.name)}
                                                        <li>
                                                                <div class="ac-genre-line">
                                                                        <span class="ac-genre-name">{genre.name}</span>
                                                                        <span class="ac-genre-val"
                                                                                >{genre.episodes}
                                                                                <span class="text-gray-500"
                                                                                        >· {genre.pct}%</span
                                                                                ></span
                                                                        >
                                                                </div>
                                                                <span class="ac-meter"
                                                                        ><i style="width: {genre.pct}%;"></i
                                                                        ></span
                                                                >
                                                        </li>
                                                {/each}
                                        </ul>
                                {:else}
                                        <p class="ac-empty">No genres watched yet</p>
                                {/if}
                        </section>
                </div>

                <div class="ac-row has-side">
                        <section class="ac-card">
                                <div class="ac-card-head">
                                        <h2>When they watch</h2>
                                        <p>Episodes by weekday and hour, in UTC</p>
                                </div>
                                <Punchcard punch={activity.punch} />
                        </section>

                        <section class="ac-card">
                                <div class="ac-card-head">
                                        <h2>Most watched</h2>
                                        <p>All time</p>
                                </div>
                                {#if activity.top.length}
                                        <ol class="ac-top">
                                                {#each activity.top as title (title.slug)}
                                                        <li>
                                                                <a class="ac-top-row" href="/anime/{title.slug}">
                                                                        {#if title.cover}
                                                                                <img
                                                                                        alt=""
                                                                                        loading="eager"
                                                                                        class="ac-top-cover"
                                                                                        src={title.cover}
                                                                                />
                                                                        {/if}
                                                                        <span class="ac-top-text">
                                                                                <span
                                                                                        data-anime-title=""
                                                                                        class="ac-top-title"
                                                                                        >{title.title}</span
                                                                                >
                                                                                <span class="ac-top-sub">{title.sub}</span>
                                                                        </span>
                                                                </a>
                                                        </li>
                                                {/each}
                                        </ol>
                                {:else}
                                        <p class="ac-empty">Nothing watched yet</p>
                                {/if}
                        </section>
                </div>

                <div class="ac-row has-side">
                        <section class="ac-card ac-feed">
                                <div class="ac-card-head">
                                        <h2>Recent activity</h2>
                                        <p>Episodes, ratings, list changes, comments and posts</p>
                                </div>
                                {#if days.length}
                                        <ActivityTrace {days} />
                                        {#if hasMore}
                                                <div class="trace-more" style="--i: {days.length}">
                                                        <span class="trace-more-spine" aria-hidden="true"></span>
                                                        <button
                                                                class="trace-more-btn"
                                                                type="button"
                                                                disabled={loading}
                                                                onclick={loadMore}
                                                        >
                                                                {loading ? 'Loading' : 'More'}
                                                        </button>
                                                </div>
                                        {/if}
                                {:else}
                                        <p class="ac-empty">No activity yet</p>
                                {/if}
                        </section>

                        <div class="ac-stack">
                                <section class="ac-card">
                                        <div class="ac-card-head">
                                                <h2>Season report</h2>
                                                <p>Last 90 days, scored against other active viewers</p>
                                        </div>
                                        {#if activity.season}
                                                <ul class="ac-season">
                                                        {#each activity.season.rows as row (row.name)}
                                                                <li>
                                                                        <div class="ac-genre-line">
                                                                                <span class="ac-genre-name">{row.name}</span>
                                                                                <span class="ac-season-val">{row.value}</span>
                                                                        </div>
                                                                        <span class="ac-meter"
                                                                                ><i style="width: {row.pct}%;"></i
                                                                        ></span>
                                                                </li>
                                                        {/each}
                                                </ul>
                                        {:else}
                                                <p class="ac-empty">No season scores yet</p>
                                        {/if}
                                </section>

                                <section class="ac-card">
                                        <div class="ac-card-head">
                                                <h2>All time</h2>
                                        </div>
                                        <dl class="ac-life">
                                                <div>
                                                        <dt>Member since</dt>
                                                        <dd>{activity.allTime.memberSince}</dd>
                                                </div>
                                                <div>
                                                        <dt>Watch time</dt>
                                                        <dd>{activity.allTime.watchTime}</dd>
                                                </div>
                                                <div>
                                                        <dt>Episodes</dt>
                                                        <dd>{activity.allTime.episodes}</dd>
                                                </div>
                                                <div>
                                                        <dt>Anime</dt>
                                                        <dd>{activity.allTime.anime}</dd>
                                                </div>
                                                <div>
                                                        <dt>Completed</dt>
                                                        <dd>{activity.allTime.completed}</dd>
                                                </div>
                                                <div>
                                                        <dt>Best streak</dt>
                                                        <dd>{activity.allTime.bestStreak} days</dd>
                                                </div>
                                                <div>
                                                        <dt>Total XP</dt>
                                                        <dd>{activity.allTime.xp}</dd>
                                                </div>
                                        </dl>
                                </section>
                        </div>
                </div>
        </div>
</div>
