<script lang="ts">
        import { xmas } from '$lib/stores/xmas.svelte';

        let { origin }: { origin?: { x: number; y: number } } = $props();

        let size = $state({ w: 1440, h: 900 });
        $effect(() => {
                const on = () => (size = { w: innerWidth, h: innerHeight });
                on();
                addEventListener('resize', on);
                return () => removeEventListener('resize', on);
        });

        const ox = $derived(origin?.x ?? size.w - 80);
        const oy = $derived(origin?.y ?? 60);
        const letters = 'MERRY CHRISTMAS'.split('');
</script>

{#if xmas.arriving}
        <aside
                aria-hidden="true"
                class="xo c-7l82dr xo-run xo-clip-on"
                style="--xo-hold: 550ms; --xo-late: 530ms; --xo-slow: 1500ms; --xo-w: {size.w}px; --xo-h: {size.h}px; --xo-cx: {size.w / 2}px; --xo-cy: {size.h * 0.47}px; --xo-ox: {ox}px; --xo-oy: {oy}px; --xo-frost: url('/xmas/frost-card.webp');"
        >
                <div class="xo-wash c-7l82dr"></div>
                <i class="xo-ring c-7l82dr"></i>
                <i class="xo-ring xo-ring-b c-7l82dr"></i>
                <div class="xo-creep c-7l82dr">
                        <i class="xo-band c-7l82dr" style="background-image: url('/xmas/frost-card.webp'); background-size: 100% 100%; opacity: .9;"></i>
                </div>
                <i class="xo-flash c-7l82dr"></i>
                <div class="xo-mark c-7l82dr">
                        <svg class="xo-crystal c-7l82dr" width="220" height="220" viewBox="0 0 100 100" fill="none" stroke="#eaf6ff" stroke-width="2.4" stroke-linecap="round" style="margin:-110px;left:0;top:0;">
                                <g>
                                        <path d="M50 6v88" /><path d="M50 20 38 30M50 20l12 10M50 80 38 70M50 80l12-10" />
                                        <path d="M12 28 88 72" /><path d="M88 28 12 72" />
                                        <path d="M24 22 20 34M24 22l12-4M76 78l4-12M76 78l-12 4" />
                                        <path d="M76 22l4 12M76 22l-12-4M24 78l-4-12M24 78l12 4" />
                                        <path d="M50 34 40 44M50 34l10 10M50 66 40 56M50 66l10-10" />
                                </g>
                        </svg>
                </div>
                <div class="xo-hero c-7l82dr" style="left:0;top:0;width:100%;height:100%;display:grid;place-items:center;">
                        <div style="display:grid;place-items:center;">
                                <svg width="150" height="150" viewBox="0 0 100 100" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" style="filter:drop-shadow(0 0 22px rgb(255 255 255 / .9));">
                                        <path d="M50 8v84" /><path d="M50 24 36 34M50 24l14 10M50 76 36 66M50 76l14-10" />
                                        <path d="M14 30 86 70" /><path d="M86 30 14 70" />
                                </svg>
                                <p class="xo-caption c-7l82dr">
                                        {#each letters as ch, i}
                                                <span class="c-7l82dr" style="--i: {i};">{ch === ' ' ? '\u00a0' : ch}</span>
                                        {/each}
                                </p>
                        </div>
                </div>
        </aside>
{/if}

