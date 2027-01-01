<script lang="ts">
	import { invalidateAll, goto } from '$app/navigation';
	import MiniBoard from '$lib/chess/MiniBoard.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const hall = $derived(
		data.hall ?? {
			ladder: [],
			open: [],
			live: [],
			recent: [],
			houseCutPercent: 10,
			stakeMin: 5,
			stakeMax: 500,
			looking: 0,
			playing: 0
		}
	);
	const ME = '/api/v1/chess';

	const kinds = [
		{ id: 'stake', label: 'For Selenite' },
		{ id: 'ranked', label: 'Ranked' },
		{ id: 'casual', label: 'Casual' }
	] as const;
	let kind = $state<'stake' | 'ranked' | 'casual'>('stake');
	let stake = $state(hall.stakeMin ?? 5);
	let busy = $state(false);
	let notice = $state('');
	let page = $state(1);
	const perPage = 6;

	const recent = $derived(hall.recent ?? []);
	const pages = $derived(Math.max(1, Math.ceil(recent.length / perPage)));
	const shown = $derived(recent.slice((page - 1) * perPage, page * perPage));
	const pot = $derived(
		Math.max(0, Math.round(stake * 2 * (1 - (hall.houseCutPercent ?? 10) / 100)) - stake)
	);
	const split = $derived((hall.ladder ?? []).length > 5);

	async function act(path: string, init: RequestInit = {}) {
		busy = true;
		notice = '';
		try {
			const res = await fetch(ME + path, {
				method: init.method ?? 'POST',
				headers: { 'content-type': 'application/json' },
				body: init.body
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) notice = body.message ?? 'That did not work';
			else if (body.game?.id) await goto(`/chess/${body.game.id}`);
			else await invalidateAll();
		} catch {
			notice = 'Network trouble. Try again.';
		}
		busy = false;
	}

	const openTable = () =>
		act('/tables', { body: JSON.stringify({ mode: kind, stake, color: 'random' }) });
	const closeTable = () =>
		data.me?.table && act(`/tables/${data.me.table.id}`, { method: 'DELETE' });
	const joinTable = (id: string) => act(`/tables/${id}/join`);
	const when = (ms: number) =>
		ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))}s` : `${Math.round(ms / 60000)}m`;
</script>

<svelte:head>
	<title>Chess · CloudHub</title>
	<meta
		name="description"
		content="Sit down at a chess table on CloudHub and play for Selenite, rating, or nothing at all."
	/>
	<link rel="stylesheet" href="/chess/hall.css" />
	<link rel="stylesheet" href="/chess/board.css" />
	<link rel="stylesheet" href="/chess/mark.css" />
</svelte:head>

<div class="sb-bleed-bg relative -mt-16 min-h-screen bg-[#06070a] pt-16 text-gray-100">
	<div class="sb-bleed-layer chx-floor hall-floor c-maz6hp"></div>
	<div class="relative z-[1] mx-auto max-w-7xl px-4 pt-8 pb-14 sm:px-6 sm:pt-10 md:px-8">
		<header class="hall-head c-maz6hp">
			<div class="hall-id c-maz6hp">
				<p class="chx-kicker">The hall</p>
				<h1 class="hall-title c-maz6hp">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="24"
						height="24"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.75"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						class="lucide-icon lucide lucide-chess-knight hall-title-icon"
						><path d="M5 20a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"
						></path><path
							d="M16.5 18c1-2 2.5-5 2.5-9a7 7 0 0 0-7-7H6.635a1 1 0 0 0-.768 1.64L7 5l-2.32 5.802a2 2 0 0 0 .95 2.526l2.87 1.456"
						></path><path d="m15 5 1.425-1.425"></path><path d="m17 8 1.53-1.53"></path><path
							d="M9.713 12.185 7 18"
						></path></svg
					>
					Chess
				</h1>
			</div>
			<p class="chx-text hall-intro c-maz6hp">
				<span class="hall-wide c-maz6hp"
					>Sit down at a table and play for Selenite, for your rating, or for nothing at all.</span
				>
				<span class="hall-narrow c-maz6hp">For Selenite, for rating, or just a game.</span>
			</p>
		</header>

		<div class="kinds c-maz6hp" role="tablist" aria-label="What the table is played for">
			{#each kinds as k, __key (k.id + ':' + __key)}
				<button
					type="button"
					role="tab"
					class="kind c-maz6hp"
					class:is-on={kind === k.id}
					aria-selected={kind === k.id}
					onclick={() => (kind = k.id)}>{k.label}</button
				>
			{/each}
		</div>

		{#if data.me?.table}
			<section class="slip c-maz6hp is-first">
				<p class="chx-text slip-msg flex-1 c-maz6hp">
					Your table is open{#if data.me.table.mode === 'stake'}
						for <b>{data.me.table.stake}</b> Selenite{/if}. Waiting for someone to sit down.
				</p>
				<button type="button" class="chx-btn slip-act c-maz6hp" disabled={busy} onclick={closeTable}
					>Close table</button
				>
			</section>
		{:else}
			<section class="slip c-maz6hp is-first">
				{#if kind === 'stake'}
					<label class="slip-field c-maz6hp" for="ch-stake">
						<span class="chx-kicker slip-label c-maz6hp">Your stake</span>
						<input
							id="ch-stake"
							class="chx-stake c-maz6hp"
							type="number"
							inputmode="numeric"
							min={hall.stakeMin}
							max={hall.stakeMax}
							step="1"
							bind:value={stake}
						/>
					</label>
					<div class="chx-chips slip-chips c-maz6hp">
						{#each [10, 25, 50, 100, 250] as chip, __key (chip + ':' + __key)}
							<button
								type="button"
								class="chx-chip c-maz6hp"
								class:is-on={stake === chip}
								onclick={() => (stake = chip)}>{chip}</button
							>
						{/each}
					</div>
					<p class="slip-sum c-maz6hp">
						<span class="chx-kicker slip-sum-l c-maz6hp">If matched, winner gains</span>
						<span
							class="slip-sum-n chx-num c-maz6hp"
							title={`Both stakes make ${stake * 2}. The house keeps ${hall.houseCutPercent}%, and the winner is paid ${pot + stake}: their own ${stake} back and ${pot} more.`}
							>+{pot}</span
						>
					</p>
				{:else}
					<p class="chx-text slip-msg flex-1 c-maz6hp">
						{kind === 'ranked'
							? 'A ranked table moves your rating. Nothing changes hands.'
							: 'A casual table is just a game. No rating, no stakes.'}
					</p>
				{/if}
				<button type="button" class="chx-btn slip-go c-maz6hp" disabled={busy} onclick={openTable}
					>Open a table</button
				>
			</section>
		{/if}

		{#if notice}<p class="chx-warn c-maz6hp">{notice}</p>{/if}

		<p class="chx-note hall-note is-top c-maz6hp">
			Staff can void a game and return the stakes if it was not played fairly.
		</p>

		<div class="hall-h c-maz6hp">
			<h2 class="chx-kicker">
				Tables with a seat free{#if hall.looking}<span class="hall-count c-maz6hp"
						>{hall.looking}</span
					>{/if}
			</h2>
		</div>

		{#if (hall.open ?? []).length}
			<div class="tables c-maz6hp">
				{#each hall.open as table, __key (table.id + ':' + __key)}
					<button type="button" class="tbl c-maz6hp" onclick={() => joinTable(table.id)}>
						<span class="tbl-seat c-maz6hp">
							<span class="tbl-free c-maz6hp">+</span>
							<span class="tbl-seat-l c-maz6hp">Seat free</span>
						</span>
						<span class="tbl-name c-maz6hp">{table.host?.name ?? 'Guest'}</span>
						<span class="tbl-board c-maz6hp">
							<MiniBoard fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" />
							{#if table.mode === 'stake'}
								<span class="tbl-pot c-maz6hp">
									<span class="tbl-pot-n chx-num c-maz6hp">{table.stake}</span>
									<span class="tbl-pot-l c-maz6hp">stake</span>
								</span>
							{/if}
						</span>
						<span class="chx-tag c-maz6hp tbl-tag">
							{table.mode === 'stake'
								? `${table.stake} Selenite`
								: table.mode === 'ranked'
									? 'Ranked'
									: 'Casual'}
						</span>
						<span class="chx-note c-maz6hp">{when(table.waiting_ms)}</span>
					</button>
				{/each}
			</div>
		{:else}
			<div class="hall-empty c-maz6hp">
				<div class="hall-empty-board c-maz6hp">
					<MiniBoard fen="8/8/8/8/8/8/8/8 w - - 0 1" />
				</div>
				<p class="chx-text mt-4">Every table is empty. Open one and someone will sit down.</p>
			</div>
		{/if}

		{#if recent.length}
			<div class="hall-h c-maz6hp">
				<h2 class="chx-kicker">Just finished</h2>
				<div
					class="pg c-maz6hp"
					role="group"
					aria-label={`Finished games, page ${page} of ${pages}`}
				>
					<button
						type="button"
						class="pg-btn c-maz6hp"
						disabled={page === 1}
						aria-label="Previous page"
						onclick={() => (page = Math.max(1, page - 1))}
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="lucide-icon lucide lucide-chevron-left h-3.5 w-3.5"
							><path d="m15 18-6-6 6-6"></path></svg
						>
					</button>
					<span class="pg-n chx-num c-maz6hp">{page}<i class="c-maz6hp">/</i>{pages}</span>
					<button
						type="button"
						class="pg-btn c-maz6hp"
						disabled={page === pages}
						aria-label="Next page"
						onclick={() => (page = Math.min(pages, page + 1))}
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="lucide-icon lucide lucide-chevron-right h-3.5 w-3.5"
							><path d="m9 18 6-6-6-6"></path></svg
						>
					</button>
				</div>
			</div>
			<div class="results c-maz6hp">
				{#each shown as game, __key (game.id + ':' + __key)}
					<a class="res c-maz6hp" href={`/chess/${game.id}`}>
						<span class="res-board c-maz6hp">
							<MiniBoard fen={game.fen} />
							{#if game.mode === 'stake'}<span class="res-tag c-maz6hp">{game.stake}</span>{/if}
						</span>
						<span class="res-line c-maz6hp">
							<span class="res-won c-maz6hp">{game.winner || 'Draw'}</span>
							{#if game.winner}<span class="res-vs c-maz6hp">beat {game.loser}</span>{:else}<span
									class="res-vs c-maz6hp">with {game.white} and {game.black}</span
								>{/if}
						</span>
						<span class="res-sub c-maz6hp"
							>{game.method} · {game.moves} moves{#if game.mode === 'stake'}
								· {game.net > 0 ? '+' : ''}{game.net}{/if}</span
						>
					</a>
				{/each}
			</div>
		{/if}

		{#if (hall.ladder ?? []).length}
			<div class="hall-h c-maz6hp">
				<h2 class="chx-kicker">Ladder</h2>
			</div>
			<ol class="ladder c-maz6hp" class:is-split={split}>
				{#each hall.ladder as row, __key (row.name + ':' + __key)}
					<li class="lad c-maz6hp">
						<span class="lad-rank chx-num c-maz6hp">{row.rank}</span>
						<img class="chx-avatar is-small" src={row.pfp || '/rover.jpg'} alt="" loading="eager" />
						<span class="lad-name c-maz6hp">{row.name}</span>
						<span class="lad-rec chx-num c-maz6hp" title="Won, lost, drawn"
							>{row.wins} / {row.losses} / {row.draws}</span
						>
						<span class="lad-n chx-num c-maz6hp">{row.rating}</span>
					</li>
				{/each}
			</ol>
		{/if}

		<p class="chx-note hall-note is-foot c-maz6hp">
			{hall.looking ?? 0} looking for a game · {hall.playing ?? 0} playing · {hall.minutes ?? 10} minutes
			a side
		</p>
	</div>
</div>
