<script lang="ts">
        import type { Heat } from '$lib/activity';

        let { heat }: { heat: Heat } = $props();
</script>

<div class="heat is-fluid" style="--cols: {heat.cols}" aria-label={heat.aria}>
        <div class="heat-months" aria-hidden="true">
                {#each heat.months as month (month.col)}
                        <span style="--col: {month.col}">{month.label}</span>
                {/each}
        </div>
        <div class="heat-grid is-loaded">
                {#each heat.cells as cell (`${cell.col}:${cell.row}`)}
                        <span
                                class="heat-cell is-{cell.level}"
                                style="--col: {cell.col}; --row: {cell.row}"
                                title={cell.title}
                        ></span>
                {/each}
        </div>
</div>
