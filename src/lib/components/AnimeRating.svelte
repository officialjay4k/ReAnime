<script lang="ts">
	import { get, post } from '$lib/api';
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
		hover || mine
			? `${((hover || mine) / 2).toFixed(1)} / 10`
			: rating.average
				? `${(rating.average * 2).toFixed(1)}`
				: fallbackScore
					? `${fallbackScore.toFixed(1)}`
					: '—'
	);

	$effect(() => {
		let live = true;
		get<Rating>(`/api/v1/anime/${encodeURIComponent(animeId)}/rating`)
			.then((res) => {
				if (live) rating = { average: res.average, total: res.total };
			})
			.catch(() => null);
		// The average is public; my own score is not.
		if (!session.user) return;
		get<{ watchlist: { anime_id: string; score: number }[] }>('/api/v1/watchlist')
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
		busy = true;
		const previous = mine;
		mine = score;
		try {
			await post('/api/v1/watchlist', { anime_id: animeId, score });
			toasts.push('Rating', `Rated ${(score / 2).toFixed(1)} / 10`, 'success');
		} catch {
			mine = previous;
			toasts.push('Rating', 'Sign in to rate this anime.', 'error');
		} finally {
			busy = false;
		}
	}

	async function clear() {
		if (busy) return;
		busy = true;
		const previous = mine;
		mine = 0;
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
		<span class="ar-tag">Rate this anime</span>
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
					stroke-width="1.5"
					class="size-5 text-zinc-600"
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
						stroke-width="1.5"
						class="ar-fill size-5 text-amber-400"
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
						stroke-width="1.5"
						class="ar-fill ar-fill-half size-5 text-amber-400"
					>
						<path
							d="M11.48 3.5a.56.56 0 0 1 1.04 0l2.13 5.11 5.52.44a.56.56 0 0 1 .32.99l-4.2 3.6 1.28 5.39a.56.56 0 0 1-.84.61L12 16.5l-4.73 2.89a.56.56 0 0 1-.84-.6l1.28-5.4-4.2-3.6a.56.56 0 0 1 .32-.99l5.52-.44Z"
						/>
					</svg>
				{/if}
				<button
					class="ar-zone ar-zone-l"
					type="button"
					disabled={busy || !session.user}
					aria-label="Rate {star * 2 - 1} out of 10"
					onmouseenter={() => (hover = session.user ? star * 2 - 1 : 0)}
					onmouseleave={() => (hover = 0)}
					onfocus={() => (hover = session.user ? star * 2 - 1 : 0)}
					onblur={() => (hover = 0)}
					onclick={() => rate(star * 2 - 1)}
				></button>
				<button
					class="ar-zone ar-zone-r"
					type="button"
					disabled={busy || !session.user}
					aria-label="Rate {star * 2} out of 10"
					onmouseenter={() => (hover = session.user ? star * 2 : 0)}
					onmouseleave={() => (hover = 0)}
					onfocus={() => (hover = session.user ? star * 2 : 0)}
					onblur={() => (hover = 0)}
					onclick={() => rate(star * 2)}
				></button>
			</span>
		{/each}
	</div>
	<div class="ar-caption">
		{#if hover || mine}
			<span class="ar-preview">{caption}</span>
		{:else}
			<span class="ar-avg">{caption}</span>
			{#if rating.total > 0}
				<span class="ar-votes"
					>· {rating.total.toLocaleString()}
					{rating.total === 1 ? 'vote' : 'votes'}</span
				>
			{/if}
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
	.ar-star {
		position: relative;
		/* The svg carries the 48px size, but before the stylesheet is applied the star
		   has no content box and its two half-star buttons measure 0x0. The minimum
		   keeps each zone a legal target from the first paint. */
		min-width: 3rem;
		min-height: 3rem;
		transition: transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
	}
	.ar-star:hover {
		transform: translateY(-1px) scale(1.12);
	}
	/* A half-star is the smallest hit zone on the page: at the 20px star size each
	   zone is 10x20, under the 24px target minimum, so every rating needs it. The
	   star grows to 48px (each half-zone 24px); on touch pointers the zones also
	   take the full 44px row height. */
	.ar-star :global(svg) {
		width: 3rem;
		height: 3rem;
	}
	.ar-stars {
		gap: 0.35rem;
	}
	@media (pointer: coarse), (max-width: 640px) {
		.ar-zone {
			min-height: 44px;
		}
	}
	.ar-fill {
		position: absolute;
		inset: 0;
		display: block;
		filter: drop-shadow(0 0 5px rgba(251, 191, 36, 0.4));
	}
	.ar-fill-half {
		width: 50%;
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
