/**
 * Minimal Markdown for post bodies: the site renders headings, bold, italics,
 * inline code, links and inline images, and nothing else.
 */
const escapeHtml = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inline = (text: string) =>
	text
		.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />')
		.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" rel="nofollow noopener">$1</a>')
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		.replace(/\|\|([^|]+)\|\|/g, '<span class="cursor-pointer rounded bg-zinc-800 text-transparent transition-colors hover:text-zinc-300">$1</span>')
.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');

export function renderMarkdown(source: string): string {
	const blocks = escapeHtml(source ?? '')
		.split(/\n{2,}/)
		.map((block) => block.trim())
		.filter(Boolean);

	return blocks
		.map((block) => {
			const heading = block.match(/^(#{1,3})\s+(.*)$/);
			if (heading) {
				const level = heading[1].length + 2;
				return `<h${level}>${inline(heading[2])}</h${level}>`;
			}
			if (/^!\[[^\]]*\]\([^)]+\)$/.test(block)) return inline(block);
			return `<p>${inline(block).replace(/\n/g, ' ')}</p>`;
		})
		.join('\n');
}
