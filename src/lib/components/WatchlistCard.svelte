<script lang="ts">
        let {
                anime,
                status = '',
                progress = 0,
                score = 0
        }: { anime: any; status?: string; progress?: number; score?: number } = $props();

        const id = $derived(String(anime?.anime_id ?? ''));
        const title = $derived(anime?.title?.english || anime?.title?.romaji || id);
        const eps = $derived(Number(anime?.episodes ?? 0));
</script>

<!-- A compact watchlist card: cover thumbnail + title + progress/score. Every
     field is painted on load; nothing is fetched on hover or scroll. -->
<a
        href={`/anime/${id}`}
        class="wl-card group block"
        data-status={String(status).toLowerCase()}
        title={title}
>
        <div class="aspect-[2/3] w-full overflow-hidden rounded-md border border-white/10 bg-zinc-900">
                <img
                        src={`/thumbs/${id}-192.webp`}
                        srcset={`/thumbs/${id}-96.webp 96w, /thumbs/${id}-192.webp 192w`}
                        sizes="(max-width: 640px) 44vw, 180px"
                        alt={title}
                        width="192"
                        height="288"
                        loading="eager"
                        decoding="async"
                        class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
        </div>
        <p class="mt-1 truncate text-[12px] font-medium text-zinc-200 group-hover:text-primary">{title}</p>
        <p class="text-[10px] text-zinc-500">
                {eps ? `${Math.min(progress, eps)} / ${eps}` : ''}{score ? ` · ★ ${score}` : ''}
        </p>
</a>
