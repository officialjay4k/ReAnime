<script lang="ts">
	import { titleOf } from '$lib/api';
	import { ui } from '$lib/stores/app.svelte';
	import { reveal } from '$lib/actions/reveal';

	interface Row {
		animeId: string;
		continueId: string;
		episodeId: string;
		language: 'sub' | 'dub';
		server: string;
		currentTime: number;
		duration: number;
		lastUpdated: string;
		progress: number;
		anime: any | null;
	}

	let { rows = [], variant = 'rail' }: { rows: Row[]; variant?: 'rail' | 'inline' } = $props();

	// v1 keeps dismissals until the row itself moves on: the stamp is the
	// `updated_at` the viewer dismissed, and a newer save makes the card return.
	const HIDDEN_KEY = 'ch_continue_hidden';
	let hidden = $state<Record<string, string>>(readHidden());
	let railEl = $state<HTMLElement | null>(null);

	function readHidden(): Record<string, string> {
		try {
			const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '{}');
			return raw && typeof raw === 'object' ? raw : {};
		} catch {
			return {};
		}
	}

	const visible = $derived(
		rows.filter((row) => {
			const stamp = hidden[row.animeId];
			if (!stamp) return true;
			return new Date(row.lastUpdated).getTime() > new Date(stamp).getTime();
		})
	);

	function dismiss(row: Row) {
		hidden = { ...hidden, [row.animeId]: row.lastUpdated };
		try {
			localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
		} catch {
			/* storage full or blocked; the card just stays */
		}
	}

	function clock(seconds: number): string {
		if (!Number.isFinite(seconds) || seconds <= 0) return '';
		const m = Math.floor(seconds / 60);
		const s = Math.floor(seconds % 60);
		return `${m}:${String(s).padStart(2, '0')}`;
	}

	function ago(iso: string): string {
		const then = new Date(iso).getTime();
		if (!Number.isFinite(then)) return '';
		const mins = Math.floor((Date.now() - then) / 60000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins}m ago`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d ago`;
		const weeks = Math.floor(days / 7);
		if (weeks < 5) return `${weeks}w ago`;
		return new Date(iso).toLocaleDateString();
	}

	const pct = (row: Row) => Math.min(100, Math.max(0, row.progress ?? 0));
</script>

{#if visible.length}
	<section class="cw-v1" class:cw-v1--inline={variant === 'inline'} bind:this={railEl} use:reveal>
		<div class="cw-head">
			<div class="cw-head-text">
				<span class="cw-eyebrow"><i></i>Resume</span>
				<h2>Continue Watching</h2>
			</div>
			{#if variant !== 'inline'}
				<a class="cw-action" href="/continue-watching">
					Your list
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"
					>
						<path d="m9 18 6-6-6-6" />
					</svg>
				</a>
			{/if}
		</div>

		<div class="cw-track">
			{#each visible as row (row.continueId)}
				{@const title = row.anime ? titleOf(row.anime, ui.romajiTitles) : row.animeId}
				<div class="cw-item">
					<a
						class="cw-card"
						href="/watch/{row.animeId}?ep={row.episodeId}&lang={row.language}&server={row.server}"
					>
						<div class="cw-thumb">
							{#if row.anime?.cover_image?.large || row.anime?.banner_image}
								<img
									src={row.anime?.banner_image || row.anime?.cover_image?.large}
									alt=""
									loading="eager"
								/>
							{/if}
							<span class="cw-shade"></span>
							<span class="cw-play">
								<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
									<path d="M8 5v14l11-7z" />
								</svg>
							</span>
							<span class="cw-ep"
								>EP {row.episodeId} · {row.language === 'dub' ? 'DUB' : 'SUB'}</span
							>
							{#if pct(row) > 0}
								<span class="cw-bar"><i style="width:{pct(row)}%"></i></span>
							{/if}
						</div>
						<div class="cw-body">
							<p class="cw-title">{title}</p>
							<p class="cw-sub">Episode {row.episodeId}</p>
							<div class="cw-foot">
								<p class="cw-watched">
									{row.currentTime > 0 ? `${clock(row.currentTime)} watched` : 'Not started'}
								</p>
								<p class="cw-meta">
									{pct(row) > 0 ? `${Math.round(pct(row))}%` : ''}{pct(row) > 0 && row.lastUpdated
										? ' · '
										: ''}{row.lastUpdated ? ago(row.lastUpdated) : ''}
								</p>
							</div>
						</div>
					</a>
					<button
						class="cw-dismiss"
						type="button"
						aria-label="Remove {title} from Continue Watching"
						title="Remove from Continue Watching"
						onclick={() => dismiss(row)}
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.5"
							aria-hidden="true"
						>
							<path d="M18 6 6 18M6 6l12 12" />
						</svg>
					</button>
				</div>
			{/each}
		</div>
	</section>
{/if}

<style>
	/* Ported from v1 ContinueWatchingRail / ContinueWatchingCards. The glass
	   tokens live here because the rail renders outside the player island. */
	.cw-v1 {
		--cw-accent: var(--primary, #3b82f6);
		--cw-glass-alpha: 0.06;
		--cw-glass-border: 0.12;
		--cw-glass-blur: 24px;
		margin: 2rem auto 0;
		max-width: 1800px;
	}

	.cw-v1--inline {
		margin: 0;
	}

	.cw-head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 1rem;
		padding: 0 1rem;
	}

	.cw-v1--inline .cw-head {
		padding: 0;
	}

	@media (min-width: 768px) {
		.cw-head {
			padding: 0 3rem;
		}
	}

	.cw-head-text {
		min-width: 0;
	}

	.cw-eyebrow {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 10px;
		font-weight: 900;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: color-mix(in srgb, var(--cw-accent) 80%, transparent);
	}

	.cw-eyebrow i {
		display: block;
		width: 4px;
		height: 4px;
		border-radius: 999px;
		background: var(--cw-accent);
		box-shadow: 0 0 8px var(--cw-accent);
	}

	.cw-head h2 {
		margin: 0.25rem 0 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.25rem;
		font-weight: 700;
		letter-spacing: -0.01em;
		color: #fff;
	}

	@media (min-width: 768px) {
		.cw-head h2 {
			font-size: 1.5rem;
		}
	}

	.cw-action {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 0.25rem;
		border: 1px solid rgba(255, 255, 255, 0.12);
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.06);
		padding: 0.375rem 0.75rem;
		font-size: 0.75rem;
		font-weight: 700;
		color: rgba(255, 255, 255, 0.7);
		text-decoration: none;
		transition:
			border-color 300ms ease,
			background 300ms ease,
			color 300ms ease;
	}

	.cw-action:hover {
		border-color: color-mix(in srgb, var(--cw-accent) 40%, transparent);
		background: rgba(255, 255, 255, 0.1);
		color: #fff;
	}

	.cw-action svg {
		width: 14px;
		height: 14px;
		transition: transform 300ms ease;
	}

	.cw-action:hover svg {
		transform: translateX(2px);
	}

	.cw-track {
		display: flex;
		gap: 1rem;
		overflow-x: auto;
		padding: 0.5rem 1rem;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}

	.cw-track::-webkit-scrollbar {
		display: none;
	}

	@media (min-width: 768px) {
		.cw-track {
			padding: 0.5rem 3rem;
		}
	}

	.cw-item {
		position: relative;
		flex-shrink: 0;
		scroll-snap-align: start;
	}

	.cw-card {
		display: block;
		width: 260px;
		overflow: hidden;
		border: 1px solid rgba(255, 255, 255, var(--cw-glass-border));
		border-radius: 16px;
		background: rgba(255, 255, 255, var(--cw-glass-alpha));
		-webkit-backdrop-filter: blur(var(--cw-glass-blur)) saturate(160%);
		backdrop-filter: blur(var(--cw-glass-blur)) saturate(160%);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.08),
			0 8px 32px rgba(0, 0, 0, 0.3);
		text-decoration: none;
		transition:
			background 300ms ease,
			border-color 300ms ease,
			transform 300ms ease,
			box-shadow 300ms ease;
	}

	@media (min-width: 768px) {
		.cw-card {
			width: 300px;
		}
	}

	.cw-card:hover {
		transform: translateY(-4px);
		border-color: color-mix(in srgb, var(--cw-accent) 50%, transparent);
		background: rgba(255, 255, 255, 0.08);
		box-shadow: 0 8px 40px rgba(59, 130, 246, 0.25);
	}

	.cw-thumb {
		position: relative;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: rgba(0, 0, 0, 0.4);
	}

	.cw-thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.8;
		transition:
			opacity 500ms ease,
			transform 500ms ease;
	}

	.cw-card:hover .cw-thumb img {
		opacity: 1;
		transform: scale(1.05);
	}

	.cw-shade {
		position: absolute;
		inset: 0;
		background: linear-gradient(to top, rgba(0, 0, 0, 0.8), transparent);
	}

	.cw-play {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0;
		transition: opacity 200ms ease;
	}

	.cw-card:hover .cw-play {
		opacity: 1;
	}

	.cw-play svg {
		width: 18px;
		height: 18px;
		transform: translateX(1px);
		color: #fff;
		background: color-mix(in srgb, var(--cw-accent) 90%, transparent);
		border-radius: 999px;
		box-shadow: 0 0 24px rgba(59, 130, 246, 0.6);
		padding: 13px;
		box-sizing: content-box;
	}

	.cw-ep {
		position: absolute;
		top: 0.5rem;
		left: 0.5rem;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 999px;
		background: rgba(0, 0, 0, 0.7);
		-webkit-backdrop-filter: blur(4px);
		backdrop-filter: blur(4px);
		padding: 0.125rem 0.5rem;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: rgba(255, 255, 255, 0.9);
	}

	.cw-bar {
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
		height: 4px;
		background: rgba(255, 255, 255, 0.2);
	}

	.cw-bar i {
		display: block;
		height: 100%;
		background: var(--cw-accent);
	}

	.cw-body {
		padding: 0.75rem;
	}

	.cw-title {
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.875rem;
		font-weight: 700;
		color: #fff;
		transition: color 200ms ease;
	}

	.cw-card:hover .cw-title {
		color: var(--cw-accent);
	}

	.cw-sub {
		margin: 0.125rem 0 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.75rem;
		color: rgba(255, 255, 255, 0.6);
	}

	.cw-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	.cw-watched,
	.cw-meta {
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 10px;
		font-variant-numeric: tabular-nums;
	}

	.cw-watched {
		color: rgba(255, 255, 255, 0.4);
	}

	.cw-meta {
		flex-shrink: 0;
		font-weight: 700;
		color: rgba(255, 255, 255, 0.45);
	}

	.cw-dismiss {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		z-index: 10;
		display: flex;
		width: 28px;
		height: 28px;
		align-items: center;
		justify-content: center;
		border: 1px solid rgba(255, 255, 255, 0.2);
		border-radius: 999px;
		background: rgba(0, 0, 0, 0.7);
		-webkit-backdrop-filter: blur(12px);
		backdrop-filter: blur(12px);
		color: rgba(255, 255, 255, 0.8);
		opacity: 0;
		transition:
			opacity 200ms ease,
			background 200ms ease,
			color 200ms ease;
	}

	.cw-item:hover .cw-dismiss,
	.cw-dismiss:focus-visible {
		opacity: 1;
	}

	.cw-dismiss:hover {
		background: rgba(239, 68, 68, 0.8);
		color: #fff;
	}

	.cw-dismiss svg {
		width: 14px;
		height: 14px;
	}

	@media (prefers-reduced-motion: reduce) {
		.cw-card,
		.cw-thumb img,
		.cw-play,
		.cw-title,
		.cw-action svg {
			transition: none;
		}

		.cw-card:hover {
			transform: none;
		}
	}
</style>
