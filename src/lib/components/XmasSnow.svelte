<script lang="ts">
        import { xmas } from '$lib/stores/xmas.svelte';

        const thin = $derived(xmas.amount < 50);
        const showers = $derived(xmas.amount < 100);
</script>

{#if xmas.enabled && xmas.amount > 0}
        <div
                class="xs c-1lu0cs7"
                class:xs-thin={thin}
                class:xs-showers={showers}
                class:xs-on={showers}
                class:xs-deep={xmas.amount >= 100}
                style="--xs-peak: {xmas.amount / 100}; --xs-len: 6s;"
                aria-hidden="true"
        >
                <div class="xs-tilt xs-tilt-a c-1lu0cs7"><div class="xs-fall xs-far c-1lu0cs7"></div></div>
                <div class="xs-tilt xs-tilt-b c-1lu0cs7"><div class="xs-fall xs-mid c-1lu0cs7"></div></div>
                <div class="xs-tilt xs-tilt-c c-1lu0cs7"><div class="xs-fall xs-near c-1lu0cs7"></div></div>
                <div class="xs-fall xs-flurry c-1lu0cs7"></div>
                <div class="xs-veil c-1lu0cs7"></div>
        </div>
{/if}
