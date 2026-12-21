<script lang="ts">
        import { durationText, type MonthBar } from '$lib/activity';

        let {
                n,
                bars,
                yLabels,
                peak
        }: {
                n: number;
                bars: MonthBar[];
                yLabels: { at: number; text: string }[];
                peak: { label: string; text: string } | null;
        } = $props();

        let active = $state<number | null>(null);
        const empty = $derived(bars.every((bar) => bar.minutes === 0));
        const peakIndex = $derived(bars.findIndex((bar) => bar.minutes === Math.max(...bars.map((b) => b.minutes))));

        const xAt = (index: number) => ((index + 0.5) / n) * 100;

        function onKey(event: KeyboardEvent) {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                event.preventDefault();
                const step = event.key === 'ArrowRight' ? 1 : -1;
                const next = active === null ? (step > 0 ? 0 : n - 1) : active + step;
                active = Math.max(0, Math.min(n - 1, next));
        }
</script>

<div class="wt" style="--n: {n}">
        <div class="wt-y" aria-hidden="true">
                {#each yLabels as label (label.at)}
                        <span style="bottom: {label.at}%">{label.text}</span>
                {/each}
        </div>
        <div
                class="wt-plot"
                role="group"
                aria-label="Watch time chart. Use the arrow keys to read each bar."
                tabindex="0"
                onkeydown={onKey}
                onmouseleave={() => (active = null)}
        >
                {#each yLabels as label (label.at)}
                        <span class="wt-grid" style="bottom: {label.at}%" aria-hidden="true"></span>
                {/each}
                <div class="wt-cols">
                        {#each bars as bar, i (bar.label)}
                                <div
                                        aria-hidden="true"
                                        class="wt-slot"
                                        class:is-active={active === i}
                                        class:is-dim={active !== null && active !== i}
                                        onmouseenter={() => (active = i)}
                                        role="presentation"
                                >
                                        {#if bar.minutes > 0}
                                                <span class="wt-bar" style="height: max(2px, {bar.pct}%)"></span>
                                                {#if peak && i === peakIndex}
                                                        <span class="wt-peak" style="bottom: {bar.pct}%">{peak.text}</span>
                                                {/if}
                                        {/if}
                                </div>
                        {/each}
                </div>
                {#if empty}
                        <p class="wt-empty">No watch time in this range</p>
                {/if}
                {#if active !== null && bars[active] && bars[active].minutes > 0}
                        <div
                                class="wt-tip"
                                class:is-start={active === 0}
                                class:is-end={active === n - 1}
                                style="--x: {xAt(active)}%"
                        >
                                <span class="wt-tip-title">{bars[active].label}</span>
                                <b>{durationText(bars[active].minutes)}</b>
                                <span class="wt-tip-sub">
                                        {bars[active].episodes}
                                        {bars[active].episodes === 1 ? 'episode' : 'episodes'}
                                </span>
                        </div>
                {/if}
        </div>
        <div class="wt-x" aria-hidden="true">
                {#each bars as bar, i (bar.label)}
                        <span style="left: {xAt(i)}%">{bar.label}</span>
                {/each}
        </div>
</div>
