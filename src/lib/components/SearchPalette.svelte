<script lang="ts">
        import { untrack } from 'svelte';
import { goto } from '$app/navigation';
        import { get, titleOf } from '$lib/api';
        import { cachedGet } from '$lib/localcache';
        import { icons } from '$lib/icons';

        let { open = $bindable(false) } = $props();

        type AnimeHit = {
                anime_id: string;
                title: { english?: string; romaji?: string; native?: string; user_preferred?: string };
                cover_image: { medium: string };
                format?: string;
                status?: string;
                season_year?: number;
        };
        type UserHit = { user_id: string; username: string; display_name: string; pfp: string; created_at: number; role: string };

        let tab = $state<'anime' | 'users'>('anime');
        let query = $state('');
        let results = $state<AnimeHit[]>([]);
        let users = $state<UserHit[]>([]);
        let trending = $state<AnimeHit[]>([]);
        let active = $state(-1);
        let input: HTMLInputElement | undefined = $state();

        const rows: (AnimeHit | UserHit)[] = $derived(
                tab === 'anime' ? (query.trim().length >= 2 ? results : trending) : users
        );

        $effect(() => {
                if (!open) return;
                query = '';
                results = [];
                users = [];
                active = 0;
                const id = setTimeout(() => input?.focus(), 30);
                cachedGet(
                        'trending',
                        () => get<{ results: AnimeHit[] }>('/api/v1/search/trending'),
                        10 * 60_000
                )
                        .then((r) => (trending = r.results ?? []))
                        .catch(() => (trending = []));
                return () => clearTimeout(id);
        });

        let timer: ReturnType<typeof setTimeout>;
        $effect(() => {
                const q = query.trim();
                clearTimeout(timer);
                if (q.length < 2) {
                        results = [];
                        users = [];
                        active = untrack(() => (rows.length ? 0 : -1));
                        return;
                }
                const kind = tab;
                timer = setTimeout(async () => {
                        try {
                                if (kind === 'anime') {
                                        const res = await cachedGet(
                                                `q:anime:${q.toLowerCase()}`,
                                                () =>
                                                        get<{ results: AnimeHit[] }>(
                                                                `/api/v1/search?limit=5&typeahead=1&q=${encodeURIComponent(q)}`
                                                        ),
                                                5 * 60_000
                                        );
                                        results = res.results ?? [];
                                } else {
                                        const res = await cachedGet(
                                                `q:user:${q.toLowerCase()}`,
                                                () =>
                                                        get<{ results: UserHit[] }>(
                                                                `/api/v1/search/users?limit=5&q=${encodeURIComponent(q)}`
                                                        ),
                                                2 * 60_000
                                        );
                                        users = res.results ?? [];
                                }
                                active = rows.length ? 0 : -1;
                        } catch {
                                results = [];
                                users = [];
                        }
                }, 200);
        });

        function go(hit: AnimeHit | UserHit) {
                open = false;
                if ('anime_id' in hit) goto(`/anime/${hit.anime_id}`);
                else goto(`/@${hit.username}`);
        }

        function onkey(e: KeyboardEvent) {
                if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        active = Math.min(rows.length - 1, active + 1);
                } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        active = Math.max(0, active - 1);
                } else if (e.key === 'Enter') {
                        e.preventDefault();
                        const q = query.trim();
                        if (rows[active]) go(rows[active]);
                        else if (q) {
                                open = false;
                                goto(`/search?q=${encodeURIComponent(q)}`);
                        }
                }
        }

        const metaOf = (a: AnimeHit) => [a.format, a.status, a.season_year].filter(Boolean).join(' · ');
        const joined = (ts: number) =>
                ts ? `Joined ${new Date(ts * 1000).toLocaleString('en-US', { month: 'short', year: 'numeric' })}` : '';
</script>

{#if open}
        <div
                data-dialog-open=""
                class="fixed inset-0 z-[20000] flex min-h-full items-start justify-center bg-black/95 p-4 text-center sm:items-center"
                role="dialog"
                aria-modal="true"
                tabindex="-1"
                onclick={(e) => {
                        if (e.target === e.currentTarget) open = false;
                }}
        >
                <div class="max-h-[calc(68dvh_/_var(--vz))] w-full max-w-2xl transform text-left transition">
                        <div class="relative mx-auto flex max-w-[600px] flex-col rounded-lg shadow-2xl">
                                <div class="flex justify-between py-1">
                                        <div class="flex items-center gap-2 px-2">
                                                <p class="my-1 text-[11px] font-bold tracking-[0.18em] text-gray-400 uppercase">Quick access</p>
                                                <div class="search-key c-pxvrwf">CTRL</div>
                                                <span class="text-gray-500">+</span>
                                                <div class="search-key c-pxvrwf">S</div>
                                        </div>
                                        <button class="px-2 text-gray-400 transition-colors hover:text-white" aria-label="Close search" onclick={() => (open = false)}>
                                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-5">{@html icons.close}</svg>
                                        </button>
                                </div>

                                <div class="search-panel search-panel--edge relative flex flex-col overflow-hidden c-pxvrwf">
                                        <div class="search-hatch pointer-events-none absolute inset-0 c-pxvrwf"></div>
                                        <div class="search-arc search-arc--input pointer-events-none c-pxvrwf"></div>
                                        <div class="search-input-dots pointer-events-none c-pxvrwf"></div>
                                        <div class="search-ruler pointer-events-none c-pxvrwf"></div>
                                        <div class="search-tabs relative flex border-b border-white/[0.07]">
                                                <button
                                                        class="flex-1 py-2.5 text-[13px] font-bold tracking-[0.12em] uppercase transition-colors duration-200 {tab === 'anime' ? 'text-primary' : 'text-gray-400 hover:text-white'}"
                                                        onclick={() => {
                                                                tab = 'anime';
                                                                active = rows.length ? 0 : -1;
                                                        }}>Anime</button
                                                >
                                                <button
                                                        class="flex-1 py-2.5 text-[13px] font-bold tracking-[0.12em] uppercase transition-colors duration-200 {tab === 'users' ? 'text-primary' : 'text-gray-400 hover:text-white'}"
                                                        onclick={() => {
                                                                tab = 'users';
                                                                active = rows.length ? 0 : -1;
                                                        }}>Users</button
                                                >
                                                <div class="tab-indicator c-pxvrwf" style="transform: translateX({tab === 'users' ? 100 : 0}%) skewX(-8deg);"></div>
                                        </div>
                                        <div class="relative flex items-center">
                                                <input
                                                        bind:this={input}
                                                        bind:value={query}
                                                        onkeydown={onkey}
                                                        class="w-full border-0 bg-transparent p-4 pr-14 font-sans text-white outline-none focus:ring-0 focus:outline-none"
                                                        autocomplete="off"
                                                        type="text"
                                                        enterkeyhint={tab === 'anime' ? 'search' : 'go'}
                                                        placeholder={tab === 'anime' ? 'Search Anime...' : 'Search Users...'}
                                                        aria-label="Search"
                                                />
                                        </div>
                                </div>

                                {#if rows.length}
                                        <div class="search-panel relative mt-2 overflow-hidden c-pxvrwf">
                                                <div class="pointer-events-none absolute inset-0 z-0"><div class="search-arc c-pxvrwf"></div></div>
                                                <ul class="scrollbar-thin relative z-10 flex max-h-[calc(50dvh_/_var(--vz))] flex-col overflow-y-auto pb-1 c-pxvrwf">
                                                        {#if tab === 'anime' && query.trim().length < 2}
                                                                <li class="search-label px-4 pt-3 pb-1 c-pxvrwf">Trending now</li>
                                                                {#each trending as anime, i}
                                                                        <li
                                                                                role="option"
                                                                                tabindex="0"
                                                                                class="search-row flex cursor-pointer items-center space-x-4 px-4 py-2.5 c-pxvrwf"
                                                                                class:is-active={active === i}
                                                                                aria-label={titleOf(anime as any)}
                                                                                aria-selected={active === i}
                                                                                onclick={() => go(anime)}
                                                                                onkeydown={(e) => e.key === 'Enter' && go(anime)}
                                                                        >
                                                                                <span class="search-rank flex-shrink-0 c-pxvrwf">{String(i + 1).padStart(2, '0')}</span>
                                                                                <img class="h-14 w-10 flex-shrink-0 rounded bg-zinc-800 object-cover shadow-lg" loading="lazy" src={anime.cover_image.medium} alt={titleOf(anime as any)} />
                                                                                <div class="min-w-0 flex-1">
                                                                                        <h3 class="truncate text-[15px] font-medium text-white" data-anime-title="">{titleOf(anime as any)}</h3>
                                                                                        <p class="truncate text-xs text-gray-400">{metaOf(anime)}</p>
                                                                                </div>
                                                                                <div class="flex-shrink-0 text-gray-500">
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-4">{@html icons['chevron-right']}</svg>
                                                                                </div>
                                                                        </li>
                                                                {/each}
                                                        {:else if tab === 'anime'}
                                                                {#each results as anime, i}
                                                                        <li
                                                                                role="option"
                                                                                tabindex="0"
                                                                                class="search-row flex cursor-pointer items-center space-x-4 border-b border-white/[0.05] px-4 py-3 last:border-b-0 c-pxvrwf"
                                                                                class:is-active={active === i}
                                                                                aria-label={titleOf(anime as any)}
                                                                                aria-selected={active === i}
                                                                                onclick={() => go(anime)}
                                                                                onkeydown={(e) => e.key === 'Enter' && go(anime)}
                                                                        >
                                                                                <div class="flex-shrink-0">
                                                                                        <img class="h-16 w-12 rounded bg-zinc-800 object-cover shadow-lg" loading="lazy" src={anime.cover_image.medium} alt={titleOf(anime as any)} />
                                                                                </div>
                                                                                <div class="min-w-0 flex-1">
                                                                                        <div class="mb-1 flex items-center">
                                                                                                <h3 class="truncate text-base font-medium text-white" data-anime-title="">{titleOf(anime as any)}</h3>
                                                                                        </div>
                                                                                        <p class="truncate text-sm text-gray-400">{metaOf(anime)}</p>
                                                                                </div>
                                                                                <div class="flex-shrink-0 text-gray-500">
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-4">{@html icons['chevron-right']}</svg>
                                                                                </div>
                                                                        </li>
                                                                {/each}
                                                        {:else}
                                                                {#each users as user, i}
                                                                        <li
                                                                                role="option"
                                                                                tabindex="0"
                                                                                class="search-row flex cursor-pointer items-center space-x-4 border-b border-white/[0.05] px-4 py-3 last:border-b-0 c-pxvrwf"
                                                                                class:is-active={active === i}
                                                                                aria-label={user.username}
                                                                                aria-selected={active === i}
                                                                                onclick={() => go(user)}
                                                                                onkeydown={(e) => e.key === 'Enter' && go(user)}
                                                                        >
                                                                                <div class="flex-shrink-0">
                                                                                        <img class="size-12 rounded-full bg-zinc-800 object-cover shadow-lg" loading="lazy" src={user.pfp || '/rover.jpg'} alt={user.username} />
                                                                                </div>
                                                                                <div class="min-w-0 flex-1">
                                                                                        <div class="mb-1 flex items-center">
                                                                                                <h3 class="truncate text-base font-medium text-white">{user.username}</h3>
                                                                                        </div>
                                                                                        <p class="truncate text-sm text-gray-400">{joined(user.created_at)}</p>
                                                                                </div>
                                                                                <div class="flex-shrink-0 text-gray-500">
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-4">{@html icons['chevron-right']}</svg>
                                                                                </div>
                                                                        </li>
                                                                {/each}
                                                        {/if}
                                                </ul>
                                        </div>
                                {/if}
                        </div>
                </div>
        </div>
{/if}
