const ENTITIES: Record<string, string> = {
        amp: '&',
        lt: '<',
        gt: '>',
        quot: '"',
        apos: "'",
        nbsp: ' ',
        '#039': "'",
        '#39': "'",
        '#34': '"'
};

const decode = (value: string) =>
        value.replace(/&(#?\w+);/g, (match, name: string) => ENTITIES[name] ?? match);

/** AniList descriptions carry `<br>` and CRLF; the UI shows plain paragraphs. */
export const cleanText = (value: unknown): string =>
        decode(String(value ?? '').replace(/<br\s*\/?>/gi, '\n\n'))
                .replace(/<\/?[a-z][^>]*>/gi, '')
                .replace(/\r\n?/g, '\n')
                .replace(/[ \t]+\n/g, '\n')
                .replace(/\n{3,}/g, '\n\n')
                .trim();

export const plainText = (value: unknown): string => cleanText(value).replace(/\s+/g, ' ').trim();

export const truncate = (value: string, max: number): string =>
        value.length <= max ? value : `${value.slice(0, value.lastIndexOf(' ', max)) || value.slice(0, max)}…`;

const ABOUT_TAGS = new Set(['br', 'b', 'strong', 'i', 'em', 'u', 's', 'p']);

const escapeText = (value: string) =>
        value.replace(/&(?!(?:#\d+|#x[0-9a-f]+|\w+);)/gi, '&amp;').replace(/>/g, '&gt;');

/**
 * AniList descriptions are small HTML fragments, and the card draws their emphasis and
 * paragraph breaks. Only the tags that carry that meaning survive, with no attributes at all,
 * so nothing but text and those tags can reach the page.
 */
export const aboutHtml = (value: unknown): string => {
        const raw = decode(String(value ?? '').replace(/\r\n?/g, '\n')).replace(/<(?![a-zA-Z/])/g, '&lt;');
        const parts: string[] = [];
        for (const token of raw.match(/<\/?[a-zA-Z][^>]*>|[^<]+/g) ?? []) {
                if (!token.startsWith('<')) {
                        parts.push(escapeText(token));
                        continue;
                }
                const name = (token.match(/^<\/?\s*([a-zA-Z0-9]+)/)?.[1] ?? '').toLowerCase();
                if (!ABOUT_TAGS.has(name)) continue;
                parts.push(token.startsWith('</') ? `</${name}>` : name === 'br' ? '<br>' : `<${name}>`);
        }
        return parts
                .join('')
                .replace(/\n{3,}/g, '\n\n')
                .trim();
};
