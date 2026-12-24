/**
 * Minimal Markdown for post bodies: the site renders headings, bold, italics,
 * inline code, links and inline images, and nothing else.
 *
 * The source is escaped before any markup is added, so a member cannot open a
 * tag. What escaping does not stop is a scheme: `[x](javascript:alert(1))`
 * survives escaping intact and becomes a live anchor. Every URL is therefore
 * checked against an allowlist before it is written into `href` or `src`, and a
 * refused URL keeps its text but loses the link.
 */
const escapeHtml = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Absolute http(s) or a single-slash path. Protocol-relative `//host` is not. */
const SAFE_URL = /^(?:https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i;

const safeUrl = (raw: string): string | null => {
	const url = raw.trim();
	if (!url || !SAFE_URL.test(url)) return null;
	// Entity-encoded quotes inside a value are inert, but a value that would
	// decode into one is not worth the risk in an attribute we build by hand.
	if (/&(?:#34|#39|quot|apos);/i.test(url)) return null;
	return url;
};

const link = (label: string, href: string) => {
	const url = safeUrl(href);
	return url ? `<a href="${url}" rel="nofollow noopener">${label}</a>` : label;
};

const image = (alt: string, src: string) => {
	const url = safeUrl(src);
	return url ? `<img src="${url}" alt="${alt}" loading="eager" />` : alt;
};

const inline = (text: string) =>
	text
		.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt, src) => image(alt, src))
		.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, href) => link(label, href))
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		.replace(
			/\|\|([^|]+)\|\|/g,
			'<span class="group-spoiler cursor-pointer rounded bg-zinc-800 text-transparent transition-colors hover:text-zinc-300">$1</span>'
		)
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
