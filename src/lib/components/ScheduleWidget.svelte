<script lang="ts">
let { days = [] }: { days: any[] } = $props();

const now = new Date();
const todayIndex = (now.getUTCDay() + 6) % 7;
let selected = $state(todayIndex);

const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const day = $derived(days[selected]);
const iso = $derived(now.toISOString().slice(0, 10).replace(/-/g, '/'));

const at = (offset: number) => {
const d = new Date(now);
d.setUTCDate(d.getUTCDate() + offset);
return d.getUTCDate();
};
</script>

<div class="hud-panel c-1asbupe">
<span class="hud-corner hud-corner-tl c-1asbupe" aria-hidden="true"></span>
<span class="hud-corner hud-corner-br c-1asbupe" aria-hidden="true"></span>
<span class="hud-vents c-1asbupe" aria-hidden="true"></span>

<div class="relative z-[1]">
<div class="w-full text-white">
<div class="sched-head mb-3 flex items-center justify-between pb-3 c-1146xe6">
<button
class="bg-zinc-850 day-tile flex size-9 min-w-6 cursor-pointer items-center justify-center text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white disabled:pointer-events-none disabled:opacity-30 c-1146xe6"
aria-label="Previous day"
disabled={selected === 0}
onclick={() => (selected = Math.max(0, selected - 1))}
>
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="m15 18-6-6 6-6"></path></svg>
</button>

<div class="flex items-center gap-1">
{#each labels as label, i}
<button
class="day-tile c-1146xe6 {i === selected
? 'bg-primary text-black'
: 'bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white'} flex h-[38px] w-11 flex-col items-center justify-center gap-0.5 transition-colors"
aria-label="{label} {at(i - todayIndex)}"
aria-pressed={i === selected}
onclick={() => (selected = i)}
>
<span class="text-[9px] font-bold tracking-[0.1em]">{label}</span>
<span class="text-[13px] leading-none font-black">{at(i - todayIndex)}</span>
</button>
{/each}
</div>

<button
class="bg-zinc-850 day-tile flex size-9 min-w-6 cursor-pointer items-center justify-center text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white disabled:pointer-events-none disabled:opacity-30 c-1146xe6"
aria-label="Next day"
disabled={selected === 6}
onclick={() => (selected = Math.min(6, selected + 1))}
>
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4"><path d="m9 18 6-6-6-6"></path></svg>
</button>
</div>

<div class="space-y-0.5">
{#each (day?.episodes ?? []).slice(0, 9) as row (row.anime_id + row.episode_number)}
<a
href="/watch/{row.anime_id}?ep={row.episode_number}"
class="sched-row c-1146xe6 relative flex items-center gap-2 rounded px-2 py-1.5 text-[11px] transition-colors"
>
<span class="w-10 shrink-0 tabular-nums text-zinc-500">{row.airing_at ?? '13:01'}</span>
<span class="min-w-0 flex-1 truncate font-medium text-zinc-200">{row.title.user_preferred || row.title.romaji}</span>
<span class="shrink-0 rounded bg-white/5 px-1 text-[9px] font-bold text-zinc-400 uppercase">{row.language ?? 'sub'}</span>
<span class="shrink-0 text-zinc-500">EP {row.episode_number}</span>
</a>
{:else}
<p class="py-6 text-center text-xs text-zinc-500">Nothing scheduled.</p>
{/each}
</div>

<div class="mt-3 flex items-center justify-between border-t border-white/5 pt-2 text-[10px] text-zinc-500">
<span>{iso} 12:19:53</span>
<a href="/schedule" class="flex items-center gap-1 rounded border border-white/10 px-2 py-1 font-bold tracking-[0.08em] text-zinc-400 uppercase transition-colors hover:text-white">
More
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-2.5"><path d="m9 18 6-6-6-6"></path></svg>
</a>
</div>
</div>
</div>
</div>
