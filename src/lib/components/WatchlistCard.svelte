<script lang="ts">
	let {
		anime,
		status = '',
		progress = 0,
		score = 0,
		hidden = false
	}: {
		anime: any;
		status?: string;
		progress?: number;
		score?: number;
		hidden?: boolean;
	} = $props();

	const id = $derived(String(anime?.anime_id ?? ''));
	// A row can point at a title this build has no metadata for; the id is still a
	// slug, and a slug reads better as a name than as a slug.
	const pretty = (s: string) =>
		s.replace(/-[a-z0-9]{6}$/, '')
			.replace(/[-_]+/g, ' ')
			.replace(/\b\w/g, (c) => c.toUpperCase());
	const title = $derived(anime?.title?.english || anime?.title?.romaji || pretty(id));
	// Thumbs are built at build time; a title outside this build has none, so the
	// row's own cover stands in rather than a blank frame.
	const cover = $derived(String(anime?.cover_image?.large ?? (anime as any)?.image ?? ''));
	const eps = $derived(Number(anime?.episodes ?? 0));
	const rating = $derived(Number(anime?.average_score ?? anime?.averageScore ?? 0));
	const ratingText = $derived(rating > 0 ? (rating > 10 ? rating / 10 : rating).toFixed(1) : '');
	const statusLabel = $derived(status ? status.charAt(0).toUpperCase() + status.slice(1) : '');
	const pct = $derived(eps ? Math.min(100, (Number(progress) / eps) * 100) : 0);
</script>

<a
	href={`/anime/${id}`}
	class="wl-card group flex w-full gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.07]"
	style:contain="layout paint"
	style:display={hidden ? 'none' : null}
	data-status={String(status).toLowerCase()}
	{title}
>
	<div
		class="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-zinc-900 sm:w-48"
	>
		<img
			src={`/thumbs/${id}-192.webp`}
			srcset={`/thumbs/${id}-96.webp 96w, /thumbs/${id}-192.webp 192w`}
			sizes="(max-width: 640px) 40vw, 192px"
			alt={title}
			width="192"
			height="108"
			loading="lazy"
			decoding="async"
			onerror={(e) => { const img = e.currentTarget as HTMLImageElement; if (cover && img.src !== cover) { img.removeAttribute('srcset'); img.src = cover; } else img.style.display = 'none'; }}
			class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
		/>
		<div
			class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 to-transparent"
		></div>
		{#if ratingText}<span
				class="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
				>★ {ratingText}</span
			>{/if}
	</div>
	<div class="flex min-w-0 flex-1 flex-col justify-center py-1">
		<p class="truncate text-[13px] font-bold text-zinc-100 group-hover:text-primary">{title}</p>
		<p class="mt-1 text-[10px] text-zinc-400">
			{eps ? `${Math.min(progress, eps)} / ${eps}` : ''}{score ? ` · ★ ${score}` : ''}
		</p>
		{#if statusLabel}<span
				class="mt-1 w-fit rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-zinc-300"
				>{statusLabel}</span
			>{/if}
		{#if eps}<div class="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
				<div class="h-full bg-primary" style={`width:${pct}%`}></div>
			</div>{/if}
	</div>
</a>
