<script lang="ts">
        import type { Punch } from '$lib/activity';

        let { punch }: { punch: Punch } = $props();

        const level = (count: number): number => {
                if (!count || !punch.max) return 0;
                const share = count / punch.max;
                return share > 0.75 ? 4 : share > 0.5 ? 3 : share > 0.25 ? 2 : 1;
        };

        let active = $state<number | null>(null);

        function onKey(event: KeyboardEvent) {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                event.preventDefault();
                const step = event.key === 'ArrowRight' ? 1 : -1;
                const next = active === null ? (step > 0 ? 0 : 167) : active + step;
                active = Math.max(0, Math.min(167, next));
        }

        const label = (index: number) =>
                `${punch.days[Math.floor(index / 24)]} ${String(index % 24).padStart(2, '0')}:00 — ${punch.cells[index]} ${
                        punch.cells[index] === 1 ? 'episode' : 'episodes'
                }`;
</script>

<div class="pc">
        <div class="pc-hours" aria-hidden="true">
                {#each punch.hours as hour, i (hour)}
                        <span style="--h: {i * 6}">{hour}</span>
                {/each}
        </div>
        <div class="pc-body">
                <div class="pc-days" aria-hidden="true">
                        {#each punch.days as day (day)}
                                <span>{day}</span>
                        {/each}
                </div>
                <div
                        class="pc-grid"
                        role="group"
                        aria-label="Episodes by weekday and hour. Use the arrow keys to read each hour."
                        tabindex="0"
                        onkeydown={onKey}
                        aria-activedescendant={active === null ? undefined : `pc-${active}`}
                >
                        {#each punch.cells as count, i (i)}
                                <span
                                        id="pc-{i}"
                                        class="pc-cell is-{level(count)}"
                                        class:is-active={active === i}
                                        aria-hidden="true"
                                        title={label(i)}
                                ></span>
                        {/each}
                </div>
        </div>
</div>
