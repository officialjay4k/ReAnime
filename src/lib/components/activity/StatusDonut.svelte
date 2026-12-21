<script lang="ts">
        let {
                total,
                rows
        }: { total: number; rows: { label: string; value: number; pct: number; colour: string }[] } = $props();

        const slices = $derived.by(() => {
                let offset = 0;
                return rows.map((row, i) => {
                        const slice = { ...row, offset, i };
                        offset += row.pct;
                        return slice;
                });
        });
</script>

<div class="sd" aria-label="Status distribution">
        <div class="sd-body">
                <svg class="sd-donut" viewBox="0 0 36 36" aria-hidden="true">
                        <circle class="sd-track" cx="18" cy="18" r="15.9155"></circle>
                        {#each slices as slice (slice.label)}
                                <circle
                                        class="sd-slice"
                                        cx="18"
                                        cy="18"
                                        r="15.9155"
                                        style="--c: {slice.colour}; --pct: {slice.pct}; --off: {slice.offset}; --i: {slice.i}"
                                ></circle>
                        {/each}
                        <text class="sd-total" x="18" y="18.4" text-anchor="middle" dominant-baseline="middle"
                                >{total}</text
                        >
                </svg>
                <ul class="sd-legend">
                        {#each rows as row, i (row.label)}
                                <li
                                        class="sd-row"
                                        style="--c: {row.colour}; --pct: {row.pct}; --i: {i}"
                                >
                                        <span class="sd-fill" aria-hidden="true"></span>
                                        <span class="sd-label">{row.label}</span>
                                        <span class="sd-pct">{Math.round(row.pct)}%</span>
                                </li>
                        {/each}
                </ul>
        </div>
</div>
