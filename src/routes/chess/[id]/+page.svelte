<script lang="ts">
	import Board from '$lib/chess/Board.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	type Game = {
		id: string;
		mode: string;
		stake: number;
		moves: string[];
		status: 'playing' | 'finished';
		result?: 'white' | 'black' | 'draw';
		method?: string;
		fen: string;
		turn: 'white' | 'black';
		legal: string[];
		last: string | null;
		your_color: 'white' | 'black' | null;
		white_player: { name: string; pfp: string } | null;
		black_player: { name: string; pfp: string } | null;
		white_rating: number | null;
		black_rating: number | null;
		clocks: { white: number; black: number };
		turn_started_at?: string;
	};

	let game = $state<Game | null>(data.game);
	let error = $state('');
	let busy = $state(false);
	let flip = $state(false);
	let now = $state(Date.now());
	let board = $state<'show' | 'hidden'>('show');

	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(id);
	});

	$effect(() => {
		if (!game || game.status !== 'playing') return;
		const id = setInterval(refresh, 2000);
		return () => clearInterval(id);
	});

	async function refresh() {
		if (!game) return;
		const res = await fetch(`/api/v1/chess/games/${game.id}`).catch(() => null);
		if (res && res.ok) game = await res.json();
	}

	async function post(path: string, body?: unknown) {
		if (!game) return;
		busy = true;
		error = '';
		const res = await fetch(`/api/v1/chess/games/${game.id}/${path}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: body ? JSON.stringify(body) : undefined
		}).catch(() => null);
		const payload = res ? await res.json().catch(() => ({})) : {};
		if (!res || !res.ok) error = payload.message ?? 'That did not work';
		else if (payload.game) game = payload.game;
		busy = false;
	}

	const move = (m: { from: string; to: string; promotion?: string }) => post('move', m);
	const resign = () => post('resign');
	const draw = () => post('draw');

	const orientation = $derived(flip ? 'black' : (game?.your_color ?? 'white'));
	const mine = $derived(game?.your_color === game?.turn && game?.status === 'playing');
	const legal = $derived(mine ? (game?.legal ?? []) : []);

	const seatClock = (side: 'white' | 'black') => {
		if (!game) return 0;
		const left = game.clocks?.[side] ?? 0;
		if (game.status !== 'playing' || game.turn !== side || !game.turn_started_at) return left;
		return Math.max(0, left - (now - +new Date(game.turn_started_at)));
	};
	const mmss = (ms: number) =>
		`${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
	const bar = (side: 'white' | 'black') => Math.max(0, Math.min(1, seatClock(side) / 600000));

	const pot = $derived(game && game.mode === 'stake' ? game.stake : 0);
	const prize = $derived(pot ? Math.round(pot * 2 * 0.9) : 0);
	const pairs = $derived.by(() => {
		const out: { n: number; white: string; black?: string }[] = [];
		(game?.moves ?? []).forEach((m, i) => {
			if (i % 2 === 0) out.push({ n: i / 2 + 1, white: m });
			else out[out.length - 1].black = m;
		});
		return out;
	});
	const pgn = $derived(
		`[White "${game?.white_player?.name ?? ''}"]\n[Black "${game?.black_player?.name ?? ''}"]\n[Result "${game?.result ?? '*'}"]\n\n` +
			pairs.map((p) => `${p.n}. ${p.white} ${p.black ?? ''}`.trim()).join(' ')
	);

	const bandWord = (g: Game) =>
		g.status !== 'finished'
			? ''
			: g.method === 'checkmate'
				? 'Checkmate'
				: g.method === 'resignation'
					? 'Resignation'
					: g.method === 'timeout'
						? 'Time out'
						: g.result === 'draw'
							? 'Draw'
							: 'Finished';
	const bandSub = (g: Game) => {
		if (g.status !== 'finished') return '';
		const winner =
			g.result === 'white'
				? g.white_player?.name
				: g.result === 'black'
					? g.black_player?.name
					: null;
		if (!winner) return `Drawn by ${g.method}.`;
		return `${winner} won by ${g.method}.`;
	};
	async function copyPgn() {
		await navigator.clipboard?.writeText(pgn);
	}
</script>

<svelte:head>
	<title
		>{game
			? `${game.white_player?.name ?? 'White'} vs ${game.black_player?.name ?? 'Black'}`
			: 'Chess'} · Re:ANIME</title
	>
	<link rel="stylesheet" href="/chess/game.css" />
	<link rel="stylesheet" href="/chess/board.css" />
	<link rel="stylesheet" href="/chess/mark.css" />
</svelte:head>

<div class="sb-bleed-bg relative -mt-16 min-h-screen bg-[#06070a] pt-16 text-gray-100">
	<div class="sb-bleed-layer chx-floor"></div>
	<div class="relative z-[1] mx-auto max-w-7xl px-4 pt-5 pb-12 sm:px-6 md:px-8">
		{#if !game}
			<div class="hall-empty c-maz6hp">
				<p class="chx-text">That game is not here. It may have been voided.</p>
				<a class="chx-btn mt-4" href="/chess">Back to the hall</a>
			</div>
		{:else}
			<div class="rm c-ynvv9a" class:is-playing={game.status === 'playing'}>
				<div class="rm-top c-ynvv9a">
					<a class="rm-back c-ynvv9a" href="/chess">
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
							class="lucide-icon lucide lucide-arrow-left h-4 w-4"
							><path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path></svg
						>
						The hall
					</a>
					<div class="rm-tools c-ynvv9a">
						<button
							type="button"
							class="chx-tool"
							aria-pressed={flip}
							aria-label="Turn the board round"
							title="Turn the board round"
							onclick={() => (flip = !flip)}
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
								class="lucide-icon lucide lucide-refresh-cw h-4 w-4"
								><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"></path><path
									d="M21 3v5h-5"
								></path></svg
							>
						</button>
						<button
							type="button"
							class="chx-tool"
							aria-pressed={board === 'hidden'}
							aria-label="Hide the board"
							title="Hide the board"
							onclick={() => (board = board === 'show' ? 'hidden' : 'show')}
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
								class="lucide-icon lucide lucide-eye-off h-4 w-4"
								><path
									d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"
								></path><path
									d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"
								></path><path d="m2 2 20 20"></path></svg
							>
						</button>
					</div>
				</div>

				<div class="rm-table c-ynvv9a">
					{#each [{ side: 'black' as const }, { side: 'white' as const }] as seat (seat.side)}
						{@const player = seat.side === 'black' ? game.black_player : game.white_player}
						{@const rating = seat.side === 'black' ? game.black_rating : game.white_rating}
						<div class="seat c-ynvv9a">
							<img class="chx-avatar" src={player?.pfp || '/rover.jpg'} alt="" />
							<div class="min-w-0 flex-1">
								<p class="seat-name c-ynvv9a">
									<span
										class="seat-side c-ynvv9a"
										title={seat.side === 'black' ? 'Black' : 'White'}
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
											class="lucide-icon lucide lucide-circle h-3 w-3"
											><circle cx="12" cy="12" r="9"></circle></svg
										>
									</span>
									<span class="truncate c-ynvv9a">{player?.name ?? 'Empty seat'}</span>
								</p>
								<div class="seat-meta c-ynvv9a">
									<span class="seat-acc chx-num c-ynvv9a" title="Rating">{rating ?? 1200}</span>
								</div>
							</div>
							<div class="seat-clock c-ynvv9a" class:is-low={seatClock(seat.side) < 30000}>
								<span class="seat-clock-n chx-num c-ynvv9a">{mmss(seatClock(seat.side))}</span>
								<span class="seat-clock-bar c-ynvv9a"
									><span style={`transform: scaleX(${bar(seat.side)})`} class="c-ynvv9a"
									></span></span
								>
							</div>
						</div>

						{#if seat.side === 'black'}
							<div class="rm-board c-ynvv9a">
								{#if board === 'show'}
									<Board
										fen={game.fen}
										{orientation}
										{legal}
										last={game.last}
										interactive={mine && !busy}
										onmove={move}
									/>
								{/if}
								{#if game.status === 'finished'}
									<div class="rm-result c-ynvv9a" role="status">
										<button
											type="button"
											class="rm-result-x c-ynvv9a"
											aria-label="Show the board"
											title="Show the board"
											onclick={() => (board = 'show')}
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
												class="lucide-icon lucide lucide-x h-4 w-4"
												><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg
											>
										</button>
										<div class="rm-band-wrap c-ynvv9a">
											<div class="rm-band c-ynvv9a">
												<span class="rm-band-trim is-top c-ynvv9a" aria-hidden="true"></span>
												<span class="rm-band-ends c-ynvv9a" aria-hidden="true"></span>
												<p class="rm-band-word c-ynvv9a">
													<i aria-hidden="true" class="c-ynvv9a"></i><b class="c-ynvv9a"
														>{bandWord(game)}</b
													><i aria-hidden="true" class="c-ynvv9a"></i>
												</p>
												<p class="rm-band-sub c-ynvv9a">{bandSub(game)}</p>
												{#if prize}
													<p class="rm-band-chip c-ynvv9a">
														<span class="rm-band-chip-l c-ynvv9a">Winner got</span>
														<span class="rm-band-chip-n chx-num c-ynvv9a">{prize}</span>
														<span class="rm-band-chip-l c-ynvv9a">Selenite</span>
													</p>
												{/if}
												<span class="rm-band-trim is-bottom c-ynvv9a" aria-hidden="true"></span>
											</div>
										</div>
									</div>
								{/if}
							</div>
						{/if}
					{/each}

					<div class="rm-rail c-ynvv9a">
						{#if error}<p class="chx-warn c-ynvv9a">{error}</p>{/if}
						{#if game.status === 'playing'}
							<p class="rail-text c-ynvv9a">
								{game.your_color
									? mine
										? 'Your move.'
										: 'Waiting for your opponent.'
									: `${game.turn === 'white' ? game.white_player?.name : game.black_player?.name} to move.`}
							</p>
							{#if game.your_color}
								<div class="rail-acts c-ynvv9a">
									<button
										type="button"
										class="chx-btn is-small is-dark"
										disabled={busy}
										onclick={draw}>Offer a draw</button
									>
									<button
										type="button"
										class="chx-btn is-small is-dark"
										disabled={busy}
										onclick={resign}>Resign</button
									>
								</div>
							{/if}
						{:else}
							<p class="rail-text c-ynvv9a">{bandSub(game)}</p>
							<div class="rail-acts c-ynvv9a">
								<a class="chx-btn is-small" href="/chess">Back to the hall</a>
							</div>
						{/if}
					</div>
				</div>

				<aside class="rm-side c-ynvv9a">
					<div class="rm-head c-ynvv9a">
						<p class="rm-status c-ynvv9a">
							<span class="chx-tag">{game.status === 'playing' ? 'Live' : 'Finished'}</span>
							<span class="chx-tag"
								>{game.mode === 'stake'
									? 'For Selenite'
									: game.mode === 'ranked'
										? 'Ranked'
										: 'Casual'}</span
							>
						</p>
						<h1 class="rm-title c-ynvv9a">
							{game.white_player?.name} vs {game.black_player?.name}
						</h1>
					</div>

					{#if pot}
						<div class="pot rm-pot c-ynvv9a">
							<div class="pot-cell c-ynvv9a">
								<p class="chx-kicker truncate">{game.white_player?.name}</p>
								<p class="pot-n chx-num c-ynvv9a">{pot}</p>
							</div>
							<div class="pot-cell c-ynvv9a">
								<p class="chx-kicker truncate">{game.black_player?.name}</p>
								<p class="pot-n chx-num c-ynvv9a">{pot}</p>
							</div>
							<div class="pot-cell is-win c-ynvv9a">
								<p class="chx-kicker">
									{game.status === 'finished' ? 'Winner got' : 'Winner gets'}
								</p>
								<p class="pot-n chx-num c-ynvv9a">{prize}</p>
							</div>
						</div>

						<div class="purse c-ynvv9a">
							<div>
								<p class="chx-kicker">
									{game.status === 'finished' ? 'Winner got' : 'Winner gets'}
								</p>
								<p class="purse-n chx-num c-ynvv9a">{prize}</p>
							</div>
							<div class="text-right">
								<p class="chx-kicker">Pot</p>
								<p class="purse-s chx-num c-ynvv9a">{pot} + {pot}</p>
							</div>
						</div>
					{/if}

					<div class="rm-live c-ynvv9a">
						{#if game.status === 'playing'}
							<p class="rm-turn c-ynvv9a">
								{game.turn === 'white' ? game.white_player?.name : game.black_player?.name} to move.
							</p>
							{#if game.your_color}
								<button type="button" class="chx-btn w-full" disabled={busy} onclick={draw}
									>Offer a draw</button
								>
							{/if}
						{:else}
							<p class="rm-turn c-ynvv9a">{bandSub(game)}</p>
							<a class="chx-btn w-full" href="/chess">Back to the hall</a>
						{/if}
					</div>

					<div class="sheet c-ynvv9a">
						<div class="sheet-head c-ynvv9a">
							<p class="chx-kicker">Score sheet</p>
							<div class="sheet-tools c-ynvv9a">
								<button
									type="button"
									class="chx-tool"
									aria-label="Copy the game"
									title="Copy the game (PGN)"
									onclick={copyPgn}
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
										class="lucide-icon lucide lucide-copy h-4 w-4"
										><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path
											d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"
										></path></svg
									>
								</button>
								<a
									class="chx-tool"
									aria-label="Save the game"
									title="Save the game as a file (PGN)"
									download={`${game.id}.pgn`}
									href={`data:text/plain;charset=utf-8,${encodeURIComponent(pgn)}`}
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
										class="lucide-icon lucide lucide-download h-4 w-4"
										><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path
											d="M7 10l5 5 5-5"
										></path><path d="M12 15V3"></path></svg
									>
								</a>
							</div>
						</div>
						{#if pairs.length}
							<ol class="c-ynvv9a">
								{#each pairs as row (row.n)}
									<li class="c-ynvv9a">
										<span class="sheet-n chx-num c-ynvv9a">{row.n}</span>
										<button type="button" class="sheet-m c-ynvv9a">{row.white}</button>
										{#if row.black}<button type="button" class="sheet-m c-ynvv9a"
												>{row.black}</button
											>{/if}
									</li>
								{/each}
							</ol>
						{:else}
							<p class="chx-note c-ynvv9a">No moves yet.</p>
						{/if}
					</div>
				</aside>
			</div>
		{/if}
	</div>
</div>
