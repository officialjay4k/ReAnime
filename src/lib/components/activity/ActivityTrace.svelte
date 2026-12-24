<script lang="ts">
        import type { FeedDay } from '$lib/activity';

        let { days }: { days: FeedDay[] } = $props();

        const longDate = (iso: string) =>
                new Date(iso).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit'
                });
</script>

<div class="trace">
        {#each days as day, dayIndex (day.label)}
                <div class="day" role="separator" aria-label={day.label} style="--i: {dayIndex}">
                        <span class="ev-clock"></span>
                        <span class="day-spine" aria-hidden="true"></span>
                        <span class="day-tag">{day.label}</span>
                        <span class="day-rule" aria-hidden="true"></span>
                </div>
                {#each day.items as item, index (item.iso + index)}
                        <div class="ev" style="--i: {index}; --c: {item.colour};">
                                <time class="ev-clock" datetime={item.iso} title={longDate(item.iso)}>{item.time}</time>
                                <span class="ev-spine" aria-hidden="true">
                                        <svg class="ev-blip" viewBox="0 0 40 48" width="40" height="48">
                                                <path pathLength="100" d="M20 0 V17 L16 21 L24 10 L20 30 V48"></path>
                                        </svg>
                                </span>
                                <a class="ev-card" href={item.href}>
                                        {#if item.cover}
                                                <img
                                                        alt=""
                                                        loading="eager"
                                                        decoding="async"
                                                        class="ev-poster"
                                                        src={item.cover}
                                                />
                                        {/if}
                                        <span class="ev-text">
                                                <span class="ev-head">
                                                        <span class="ev-verb">{item.verb}</span>
                                                        <span class="ev-clock-inline" title={longDate(item.iso)}
                                                                >{item.time}</span
                                                        >
                                                </span>
                                                <span class="ev-title">{item.title}</span>
                                        </span>
                                </a>
                        </div>
                {/each}
        {/each}
</div>
