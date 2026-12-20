<script lang="ts">
	import { PIECES } from './pieces';

	type Move = { from: string; to: string; promotion?: string };

	type Props = {
		fen: string;
		orientation?: 'white' | 'black';
		legal?: string[];
		last?: string | null;
		interactive?: boolean;
		onmove?: (move: Move) => void;
	};
	let {
		fen,
		orientation = 'white',
		legal = [],
		last = null,
		interactive = false,
		onmove
	}: Props = $props();

	const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
	const ranks = [8, 7, 6, 5, 4, 3, 2, 1];

	const board = $derived.by(() => {
		const rows = fen.split(' ')[0]?.split('/') ?? [];
		const map = new Map<string, string>();
		rows.forEach((row, r) => {
			let file = 0;
			for (const ch of row) {
				if (/\d/.test(ch)) file += Number(ch);
				else {
					map.set(`${files[file]}${8 - r}`, ch);
					file += 1;
				}
			}
		});
		return map;
	});

	const order = $derived.by(() => {
		const rs = orientation === 'white' ? ranks : [...ranks].reverse();
		const fs = orientation === 'white' ? files : [...files].reverse();
		const cells: { sq: string; dark: boolean }[] = [];
		for (const rank of rs)
			for (const file of fs) {
				const dark = (files.indexOf(file) + rank) % 2 === 0;
				cells.push({ sq: `${file}${rank}`, dark });
			}
		return cells;
	});

	let selected = $state<string | null>(null);
	let dragging = $state<string | null>(null);

	const targets = $derived(
		selected ? legal.filter((m) => m.startsWith(selected!)).map((m) => m.slice(2, 4)) : []
	);
	const lastPair = $derived(last ? [last.slice(0, 2), last.slice(2, 4)] : []);

	function pick(sq: string) {
		if (!interactive) return;
		const piece = board.get(sq);
		const mine = piece
			? orientation === 'white'
				? piece === piece.toUpperCase()
				: piece === piece.toLowerCase()
			: false;
		if (selected && targets.includes(sq)) {
			const move = legal.find((m) => m.startsWith(selected!) && m.slice(2, 4) === sq);
			const promotion = move && move.length > 4 ? move.slice(4) : undefined;
			selected = null;
			onmove?.({ from: move?.slice(0, 2) ?? '', to: sq, promotion });
			return;
		}
		if (selected === sq) selected = null;
		else if (piece && mine && legal.some((m) => m.startsWith(sq))) selected = sq;
		else selected = null;
	}

	function drop(event: DragEvent, sq: string) {
		event.preventDefault();
		if (!dragging) return;
		const from = dragging;
		dragging = null;
		const move = legal.find((m) => m.startsWith(from) && m.slice(2, 4) === sq);
		if (move) onmove?.({ from, to: sq, promotion: move.length > 4 ? move.slice(4) : undefined });
	}
</script>

<div class="cb c-1nb7x4r" role="grid" aria-label="Chess board">
	{#each order as cell, i (cell.sq)}
		{@const piece = board.get(cell.sq)}
		{@const canMove = interactive && legal.some((m) => m.startsWith(cell.sq))}
		<button
			type="button"
			class="cb-sq c-1nb7x4r"
			class:is-dark={cell.dark}
			class:is-last={lastPair.includes(cell.sq)}
			class:is-selected={selected === cell.sq}
			class:can-move={canMove}
			aria-label={piece
				? `${piece === piece.toUpperCase() ? 'white' : 'black'} ${
						{ k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }[
							piece.toLowerCase()
						]
					} on ${cell.sq}`
				: cell.sq}
			aria-disabled={!interactive}
			tabindex={interactive ? 0 : -1}
			draggable={canMove}
			ondragstart={() => (dragging = cell.sq)}
			ondragover={(e) => e.preventDefault()}
			ondrop={(e) => drop(e, cell.sq)}
			onclick={() => pick(cell.sq)}
		>
			{#if i % 8 === 0}<span class="cb-rank c-1nb7x4r">{cell.sq[1]}</span>{/if}
			{#if Math.floor(i / 8) === 7}<span class="cb-file c-1nb7x4r">{cell.sq[0]}</span>{/if}
			{#if selected && targets.includes(cell.sq)}
				<span class="cb-dot c-1nb7x4r" class:is-capture={!!piece}></span>
			{/if}
			{#if piece}
				<svg
					viewBox="0 0 100 100"
					aria-hidden="true"
					class="cp c-1pwg6bh"
					class:is-white={piece === piece.toUpperCase()}
				>
					{@html PIECES[(piece === piece.toUpperCase() ? 'w' : 'b') + piece.toLowerCase()] ?? ''}
				</svg>
			{/if}
		</button>
	{/each}
</div>
