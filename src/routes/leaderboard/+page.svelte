<script lang="ts">
        import { page } from '$app/state';
        import RankedName from '$lib/components/RankedName.svelte';

        type Board = 'completed' | 'shards';
        interface Entry {
                rank: number;
                id: string;
                username: string;
                displayName: string;
                pfp: string;
                nameplate: string;
                level: number;
                tier: string;
                completed: number;
                shards: number;
                shardsBreakdown: Record<string, number> | null;
        }

        const data = page.data as unknown as { mostCompleted: Entry[]; mostShards: Entry[] };
        let board = $state<Board>('completed');
        const rows = $derived(board === 'completed' ? data.mostCompleted : data.mostShards);
        const valueOf = (e: Entry) => (board === 'completed' ? e.completed : e.shards);
        const labelOf = () => (board === 'completed' ? 'completed' : 'shards');

        const tabs: { id: Board; label: string }[] = [
                { id: 'completed', label: 'Most completed' },
                { id: 'shards', label: 'Most shards' }
        ];

        const medal = (rank: number) =>
                rank === 1
                        ? 'text-amber-300 border-amber-300/40 bg-amber-300/10'
                        : rank === 2
                                ? 'text-slate-200 border-slate-200/30 bg-slate-200/10'
                                : rank === 3
                                        ? 'text-orange-300 border-orange-300/30 bg-orange-300/10'
                                        : 'text-zinc-400 border-white/10 bg-white/[0.03]';
</script>

<svelte:head>
        <title>Leaderboard | CloudHub</title>
</svelte:head>

<div class="mx-auto min-h-screen w-full max-w-5xl px-4 pb-24 pt-10 md:px-8">
        <header class="mb-8 text-center">
                <p class="text-[11px] font-black uppercase tracking-[0.28em] text-primary">CloudHub hall of fame</p>
                <h1 class="mt-2 text-4xl font-black tracking-tight text-white md:text-5xl">Leaderboard<span class="sr-only"> — Global ranking and hall of fame</span></h1>
                <p class="mx-auto mt-2 max-w-xl text-sm text-zinc-400">
                        The community's most completed libraries and highest shard scores.
                </p>
        </header>

        <div class="mb-6 flex justify-center gap-2">
                {#each tabs as t}
                        <button
                                type="button"
                                class="rounded-full border px-4 py-2 text-sm font-bold transition-colors {board === t.id
                                        ? 'border-primary/60 bg-primary/15 text-white'
                                        : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'}"
                                onclick={() => (board = t.id)}
                        >
                                {t.label}
                        </button>
                {/each}
        </div>

        <div class="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
                {#each rows as entry (entry.id)}
                        <a
                                href={`/@${entry.username}`}
                                class="flex items-center gap-4 border-b border-white/5 px-4 py-3 transition-colors last:border-b-0 hover:bg-white/[0.04] md:px-6"
                        >
                                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-black {medal(entry.rank)}"
                                        >{entry.rank}</span
                                >
                                <img
                                        src={entry.pfp || '/rover.jpg'}
                                        alt=""
                                        class="h-10 w-10 shrink-0 rounded-full border border-white/10 bg-zinc-900 object-cover"
                                />
                                <div class="min-w-0 flex-1">
                                        <div class="truncate text-sm font-bold text-white">
                                                <RankedName name={entry.displayName} level={entry.level} plate={entry.nameplate} />
                                        </div>
                                        <div class="text-[11px] text-zinc-500">
                                                Level {entry.level} · {entry.tier}
                                        </div>
                                </div>
                                <div class="text-right">
                                        <div class="text-base font-black tabular-nums text-white">{valueOf(entry).toLocaleString('en-US')}</div>
                                        <div class="text-[10px] uppercase tracking-wider text-zinc-500">{labelOf()}</div>
                                </div>
                        </a>
                {:else}
                        <p class="px-6 py-10 text-center text-sm text-zinc-500">No players on this board yet.</p>
                {/each}
        </div>
</div>
