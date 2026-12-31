<script lang="ts">
	import { get, getWatchlist, post } from '$lib/api';
	import { toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';

	let {
		animeId,
		fallbackScore = null as number | null
	}: { animeId: string; fallbackScore?: number | null } = $props();

	type Rating = { average: number | null; total: number };
	let rating = $state<Rating>({ average: null, total: 0 });
	let mine = $state(0);
	let hover = $state(0);
	let busy = $state(false);

	const shown = $derived(hover || mine);
	const caption = $derived(
		rating.average
			? `${(rating.average * 2).toFixed(1)}`
			: fallbackScore
				? `${fallbackScore.toFixed(1)}`
				: '—'
	);

	/** A guest's score lives on the device, the way the reference keeps it on theirs. */
	const guestKey = $derived(`rating:${animeId}`);

	$effect(() => {
		let live = true;
		get<Rating>(`/api/v1/anime/${encodeURIComponent(animeId)}/rating`)
			.then((res) => {
				if (live) rating = { average: res.average, total: res.total };
			})
			.catch(() => null);
		// The session is unknown until the shell has answered; asking for the watchlist
		// before then sent a guest's request to the server and logged a 401.
		if (!session.ready) return;
		if (!session.user) {
			if (typeof localStorage !== 'undefined')
				mine = Number(localStorage.getItem(guestKey) ?? 0) || 0;
			return;
		}
		getWatchlist<{ watchlist: { anime_id: string; score: number }[] }>(
			String((session.user as any)?.id ?? (session.user as any)?.email ?? 'me')
		)
			.then((res) => {
				if (!live) return;
				const row = res.watchlist?.find((w) => w.anime_id === animeId);
				mine = Number(row?.score ?? 0);
			})
			.catch(() => null);
		return () => {
			live = false;
		};
	});

	async function rate(score: number) {
		if (busy) return;
		const previous = mine;
		mine = score;
		if (!session.user) {
			if (typeof localStorage !== 'undefined') localStorage.setItem(guestKey, String(score));
			toasts.push(`Rated ${score}/10`, undefined, 'success');
			return;
		}
		busy = true;
		try {
			await post('/api/v1/watchlist', { anime_id: animeId, score });
			toasts.push(`Rated ${score}/10`, undefined, 'success');
		} catch {
			mine = previous;
			toasts.push('Could not save that rating.', undefined, 'error');
		} finally {
			busy = false;
		}
	}

	async function clear() {
		if (busy) return;
		const previous = mine;
		mine = 0;
		if (!session.user) {
			if (typeof localStorage !== 'undefined') localStorage.removeItem(guestKey);
			return;
		}
		busy = true;
		try {
			await post('/api/v1/watchlist', { anime_id: animeId, score: 0 });
		} catch {
			mine = previous;
		} finally {
			busy = false;
		}
	}
</script>

<div class="anime-rating" class:is-rated={mine > 0}>
	<span class="ar-arc" aria-hidden="true"></span>
	<span class="ar-dots" aria-hidden="true"></span>
	<div class="ar-head">
		<span class="ar-tag">{mine > 0 ? `Your rating · ${mine}/10` : 'Rate this anime'}</span>
		<span class="ar-side">
			{#if mine > 0}
				<button class="ar-clear" type="button" aria-label="Clear rating" onclick={clear}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3"
						><path d="M18 6 6 18M6 6l12 12" /></svg
					>
				</button>
			{/if}
		</span>
	</div>
	<div
		class="ar-stars"
		role="group"
		aria-label="Rate this anime from 1 to 10 (half a star = 1 point)"
	>
		{#each [1, 2, 3, 4, 5] as star, __key (star + ':' + __key)}
			<span class="ar-star">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					class="size-6 text-zinc-700"
				>
					<path
						d="M11.48 3.5a.56.56 0 0 1 1.04 0l2.13 5.11 5.52.44a.56.56 0 0 1 .32.99l-4.2 3.6 1.28 5.39a.56.56 0 0 1-.84.61L12 16.5l-4.73 2.89a.56.56 0 0 1-.84-.6l1.28-5.4-4.2-3.6a.56.56 0 0 1 .32-.99l5.52-.44Z"
					/>
				</svg>
				{#if shown >= star * 2}
					<svg
						viewBox="0 0 24 24"
						fill="currentColor"
						stroke="currentColor"
						stroke-width="2"
						class="ar-fill size-6 text-amber-400"
					>
						<path
							d="M11.48 3.5a.56.56 0 0 1 1.04 0l2.13 5.11 5.52.44a.56.56 0 0 1 .32.99l-4.2 3.6 1.28 5.39a.56.56 0 0 1-.84.61L12 16.5l-4.73 2.89a.56.56 0 0 1-.84-.6l1.28-5.4-4.2-3.6a.56.56 0 0 1 .32-.99l5.52-.44Z"
						/>
					</svg>
				{:else if shown >= star * 2 - 1}
					<svg
						viewBox="0 0 24 24"
						fill="currentColor"
						stroke="currentColor"
						stroke-width="2"
						class="ar-fill ar-fill-half size-6 text-amber-400"
					>
						<path
							d="M11.48 3.5a.56.56 0 0 1 1.04 0l2.13 5.11 5.52.44a.56.56 0 0 1 .32.99l-4.2 3.6 1.28 5.39a.56.56 0 0 1-.84.61L12 16.5l-4.73 2.89a.56.56 0 0 1-.84-.6l1.28-5.4-4.2-3.6a.56.56 0 0 1 .32-.99l5.52-.44Z"
						/>
					</svg>
				{/if}
				<button
					class="ar-zone ar-zone-l"
					type="button"
					disabled={busy}
					aria-label="Rate {star * 2 - 1} out of 10"
					onmouseenter={() => (hover = star * 2 - 1)}
					onmouseleave={() => (hover = 0)}
					onfocus={() => (hover = star * 2 - 1)}
					onblur={() => (hover = 0)}
					onclick={() => rate(star * 2 - 1)}
				></button>
				<button
					class="ar-zone ar-zone-r"
					type="button"
					disabled={busy}
					aria-label="Rate {star * 2} out of 10"
					onmouseenter={() => (hover = star * 2)}
					onmouseleave={() => (hover = 0)}
					onfocus={() => (hover = star * 2)}
					onblur={() => (hover = 0)}
					onclick={() => rate(star * 2)}
				></button>
			</span>
		{/each}
	</div>
	<div class="ar-caption">
		<svg
			viewBox="0 0 24 24"
			fill="currentColor"
			stroke="currentColor"
			stroke-width="2"
			class="size-3 text-amber-400"
			aria-hidden="true"
		>
			<path
				d="M11.48 3.5a.56.56 0 0 1 1.04 0l2.13 5.11 5.52.44a.56.56 0 0 1 .32.99l-4.2 3.6 1.28 5.39a.56.56 0 0 1-.84.61L12 16.5l-4.73 2.89a.56.56 0 0 1-.84-.6l1.28-5.4-4.2-3.6a.56.56 0 0 1 .32-.99l5.52-.44Z"
			/>
		</svg>
		<span class="ar-avg">{caption}</span>
		{#if rating.total > 0}
			<span class="ar-votes"
				>· {rating.total.toLocaleString()}
				{rating.total === 1 ? 'vote' : 'votes'}</span
			>
		{/if}
	</div>
</div>

<style>
	.anime-rating {
		position: relative;
		overflow: hidden;
		border-radius: 8px;
		border: 1px solid rgba(255, 255, 255, 0.08);
		background:
			repeating-linear-gradient(115deg, rgba(255, 255, 255, 0.04) 0 1px, transparent 1px 22px),
			#00000073;
		padding: 0.7rem 0.8rem 0.6rem;
	}
	.ar-arc {
		position: absolute;
		top: -16px;
		right: -16px;
		width: 100px;
		height: 100px;
		z-index: 1;
		pointer-events: none;
		background: repeating-radial-gradient(
			circle at 100% 0%,
			transparent 0 8px,
			rgba(255, 255, 255, 0.14) 8px 9px,
			transparent 9px 18px
		);
		-webkit-mask-image: radial-gradient(circle at 100% 0%, #000 20%, transparent 70%);
		mask-image: radial-gradient(circle at 100% 0%, #000 20%, transparent 70%);
	}
	.anime-rating.is-rated .ar-arc {
		background: repeating-radial-gradient(
			circle at 100% 0%,
			transparent 0 8px,
			color-mix(in oklch, var(--primary) 35%, transparent) 8px 9px,
			transparent 9px 18px
		);
	}
	.ar-dots {
		position: absolute;
		right: 0.5rem;
		bottom: 0.45rem;
		width: 36px;
		height: 22px;
		z-index: 1;
		pointer-events: none;
		background-image: radial-gradient(circle, rgba(255, 255, 255, 0.45) 1px, transparent 1.5px);
		background-size: 6px 6px;
		-webkit-mask-image: linear-gradient(315deg, #000 15%, transparent 78%);
		mask-image: linear-gradient(315deg, #000 15%, transparent 78%);
		opacity: 0.8;
	}
	.ar-head {
		position: relative;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 0.55rem;
	}
	.ar-side {
		position: absolute;
		right: 0;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		align-items: center;
	}
	.ar-tag {
		display: inline-flex;
		align-items: center;
		padding: 0.24rem 0.6rem;
		clip-path: polygon(4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%, 0 4px);
		background: #000c;
		font-size: 0.58rem;
		font-weight: 800;
		letter-spacing: 0.09em;
		text-transform: uppercase;
		color: var(--primary);
		transition:
			background 0.2s ease,
			color 0.2s ease;
	}
	.anime-rating.is-rated .ar-tag {
		background: var(--primary);
		color: #04140a;
	}
	.ar-clear {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.15rem;
		border-radius: 4px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		background: #ffffff0d;
		color: #9ca3af;
		transition:
			color 0.2s ease,
			border-color 0.2s ease;
	}
	.ar-clear:hover {
		color: #fff;
		border-color: #ffffff40;
	}
	.ar-stars {
		position: relative;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
	}
	/* Two zones share one star, so the star box is 48px wide for each zone to reach the
	   24px minimum target. The painted star stays 24px and is centred in the box. */
	.ar-star {
		position: relative;
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
	}
	/* 24px like the reference. On touch the half-star targets reach 44px without
	   changing the painted size. */
	.ar-star :global(svg) {
		width: 1.5rem;
		height: 1.5rem;
	}
	.ar-stars {
		gap: 0.4rem;
	}
	.ar-fill {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 1.5rem;
		height: 1.5rem;
		transform: translate(-50%, -50%);
		display: block;
		filter: drop-shadow(0 0 5px rgba(251, 191, 36, 0.4));
	}
	/* Half a star covers the left half of the painted star, not of the 48px box. */
	.ar-fill-half {
		width: 0.75rem;
		transform: translate(-100%, -50%);
		overflow: hidden;
	}
	.ar-zone {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 50%;
	}
	.ar-zone:disabled {
		opacity: 0.5;
	}
	.ar-zone-l {
		left: 0;
	}
	.ar-zone-r {
		right: 0;
	}
	/* On touch the painted star grows with its 48px box; the targets are already 24x48. */
	@media (pointer: coarse) {
		.ar-star :global(svg) {
			width: 3rem;
			height: 3rem;
		}
		.ar-fill {
			width: 3rem;
			height: 3rem;
		}
		.ar-fill-half {
			width: 1.5rem;
		}
	}
	.ar-caption {
		position: relative;
		z-index: 3;
		margin-top: 0.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-height: 1rem;
		font-size: 0.68rem;
		font-weight: 500;
		color: #8b929e;
	}
	.ar-preview {
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		color: #fbbf24;
		text-shadow: 0 0 8px rgba(251, 191, 36, 0.35);
	}
	.ar-votes {
		font-variant-numeric: tabular-nums;
	}
</style>
