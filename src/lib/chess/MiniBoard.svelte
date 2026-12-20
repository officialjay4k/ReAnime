<script lang="ts">
	import { PIECES } from './pieces';

	type Props = { fen: string; class?: string };
	let { fen, class: klass = '' }: Props = $props();

	const grid = $derived.by(() => {
		const rows = fen.split(' ')[0]?.split('/') ?? [];
		const squares: (string | null)[] = [];
		for (const row of rows) {
			for (const ch of row) {
				if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i += 1) squares.push(null);
				else squares.push(ch);
			}
		}
		while (squares.length < 64) squares.push(null);
		return squares;
	});
</script>

<div class="cm c-17mbsp2 {klass}" aria-hidden="true">
	{#each grid as piece, i (i)}
		<span class="cm-sq c-17mbsp2" class:is-dark={Math.floor(i / 8) % 2 === (i % 2 ? 0 : 1)}>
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
		</span>
	{/each}
</div>
