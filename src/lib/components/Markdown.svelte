<script lang="ts">
	let { text = '', class: klass = '' }: { text?: string; class?: string } = $props();

	type Block = { kind: 'img'; src: string } | { kind: 'html'; html: string };

	const escape = (s: string) =>
		s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

	// Same allowlist as the server renderer: an escaped string still carries a
	// scheme, and `[x](javascript:...)` would otherwise become a live anchor.
	const safeUrl = (url: string) => (/^(?:https?:\/\/|\/(?!\/))/i.test(url) ? url : '');

	const inline = (raw: string) =>
		escape(raw)
			.replace(/!\[[^\]]*\]\(([^)\s]+)\)/g, (match, src) => (safeUrl(src) ? '' : match))
			.replace(
				/\|\|(.+?)\|\|/g,
				'<button type="button" class="spoiler group-spoiler" data-spoiler>$1</button>'
			)
			.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
				const url = safeUrl(href);
				return url
					? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
					: match;
			})
			.replace(/(?<![\w])_([^_\n]+)_(?![\w])/g, '<em>$1</em>')
			.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
			.replace(/(?<![\w*])\*([^*\n]+)\*(?![\w*])/g, '<em>$1</em>')
			.replace(/`([^`]+)`/g, '<code>$1</code>');

	const blocks = $derived.by<Block[]>(() => {
		const out: Block[] = [];
		let buffer: string[] = [];
		const flush = () => {
			if (buffer.length) out.push({ kind: 'html', html: inline(buffer.join('\n')) });
			buffer = [];
		};
		for (const line of String(text ?? '').split('\n')) {
			const img = line.match(/^\s*!\[[^\]]*\]\(([^)\s]+)\)\s*$/);
			if (img && safeUrl(img[1])) {
				flush();
				out.push({ kind: 'img', src: img[1] });
			} else {
				buffer.push(line);
			}
		}
		flush();
		return out;
	});

	const reveal = (event: MouseEvent) => {
		const el = event.target as HTMLElement;
		if (el?.dataset?.spoiler !== undefined) el.classList.add('is-open');
	};
</script>

<div class="md-body {klass}" onclick={reveal} role="presentation">
	{#each blocks as block}
		{#if block.kind === 'img'}
			<img class="md-img" src={block.src} alt="" loading="eager" />
		{:else}
			{@html block.html}
		{/if}
	{/each}
</div>

<style>
	.md-body {
		display: block;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.md-body :global(em) {
		color: #d4d4d8;
	}
	.md-body :global(strong) {
		color: #fff;
		font-weight: 700;
	}
	.md-body :global(a) {
		color: var(--primary);
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.md-body :global(code) {
		border-radius: 4px;
		background: rgb(255 255 255 / 0.06);
		padding: 0.1rem 0.3rem;
		font-size: 0.85em;
	}

	/* Typography's prose rules draw backticks around inline code; the reference does not. */
	.md-body :global(code)::before,
	.md-body :global(code)::after {
		content: none;
	}
	/*
	 * The reference draws an inline spoiler as a rounded chip on zinc-800 with the
	 * words transparent; hovering peeks at them and a click drops the chip. Its
	 * text is bold once revealed, and December repaints the chip green.
	 */
	.md-body :global(.spoiler) {
		border-radius: 4px;
		background: #27272a;
		color: transparent;
		font-weight: 600;
		cursor: pointer;
		padding: 0 4px;
		user-select: none;
		transition:
			background-color 0.15s ease,
			color 0.15s ease;
	}
	.md-body :global(.spoiler:hover),
	.md-body :global(.spoiler:focus-visible) {
		color: #a1a1aa;
		outline: none;
	}
	.md-body :global(.spoiler.is-open) {
		background: rgb(255 255 255 / 0.06);
		color: #fff;
		cursor: text;
		user-select: text;
	}
	:global(html.xmas) .md-body :global(.spoiler) {
		background: color-mix(in oklch, #a3e635 46%, #06120a);
	}
	:global(html.xmas) .md-body :global(.spoiler:hover),
	:global(html.xmas) .md-body :global(.spoiler:focus-visible) {
		color: color-mix(in oklch, #d9f99d 85%, #fff);
	}
	:global(html.xmas) .md-body :global(.spoiler.is-open) {
		background: color-mix(in oklch, #a3e635 18%, transparent);
		color: color-mix(in oklch, #ecfccb 90%, #fff);
	}
	.md-img {
		max-width: 100%;
		border-radius: 0.75rem;
		border: 1px solid rgb(255 255 255 / 0.08);
	}
</style>
