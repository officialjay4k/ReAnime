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
