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
	const title = $derived(anime?.title?.english || anime?.title?.romaji || id);
	const eps = $derived(Number(anime?.episodes ?? 0));
	const rating = $derived(Number(anime?.average_score ?? anime?.averageScore ?? 0));
	const ratingText = $derived(rating > 0 ? (rating > 10 ? rating / 10 : rating).toFixed(1) : '');
	const statusLabel = $derived(status ? status.charAt(0).toUpperCase() + status.slice(1) : '');
	const pct = $derived(eps ? Math.min(100, (Number(progress) / eps) * 100) : 0);
</script>

<a
	href={`/anime/${id}`}
	class="wl-card group block transition-transform duration-300 hover:-translate-y-1 hover:scale-[1.02]"
	style:contain="layout paint"
	style:display={hidden ? 'none' : null}
	data-status={String(status).toLowerCase()}
	{title}
>
	<div
		class="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-white/10 bg-zinc-900"
	>
		<img
			src={`/thumbs/${id}-192.webp`}
			srcset={`/thumbs/${id}-96.webp 96w, /thumbs/${id}-192.webp 192w`}
			sizes="(max-width: 640px) 44vw, 180px"
			alt={title}
			width="192"
			height="288"
			loading="eager"
			decoding="async"
			class="h-full w-full object-cover transition-[transform,filter] duration-300 group-hover:scale-105 group-hover:blur-[2px] group-hover:brightness-90"
		/>
		<div
			class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/5 to-transparent"
		></div>
		{#if ratingText}
			<span
				class="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
				>★ {ratingText}</span
			>
		{/if}
		{#if statusLabel}
			<span
				class="absolute right-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-zinc-200"
				>{statusLabel}</span
			>
		{/if}
		{#if eps}
			<div class="absolute inset-x-0 bottom-0 h-1 bg-white/15">
				<div class="h-full bg-primary" style={`width:${pct}%`}></div>
			</div>
		{/if}
	</div>
	<p class="mt-1 truncate text-[12px] font-medium text-zinc-200 group-hover:text-primary">
		{title}
	</p>
	<p class="text-[10px] text-zinc-500">
		{eps ? `${Math.min(progress, eps)} / ${eps}` : ''}{score ? ` · ★ ${score}` : ''}
	</p>
</a>
