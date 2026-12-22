import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../src/lib/markdown';

/**
 * Post bodies are written by members and rendered with `{@html}`, so every
 * payload below is something a member could type into a post today.
 *
 * The assertions are structural rather than textual: `onerror=alert(1)` inside
 * an `href` value is inert, `onerror=alert(1)` as an attribute is not. So the
 * render is parsed for attributes, and every one must be on the allowlist with
 * a safe scheme.
 */
const ATTR = /([a-zA-Z-]+)="([^"]*)"/g;

function attributes(html: string) {
	const found: { name: string; value: string }[] = [];
	for (const match of html.matchAll(ATTR))
		found.push({ name: match[1].toLowerCase(), value: match[2] });
	return found;
}

const ALLOWED = new Set(['href', 'src', 'alt', 'class', 'loading', 'rel', 'target', 'title']);
const SAFE_URL = /^(https?:\/\/|\/(?!\/))/i;

describe('renderMarkdown escaping', () => {
	const hostile = [
		'<script>alert(1)</script>',
		'<img src=x onerror=alert(1)>',
		'[click](javascript:alert(1))',
		'[click](JaVaScRiPt:alert(1))',
		'[click]( javascript:alert(1) )',
		'![x](javascript:alert(1))',
		'[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
		'[x](vbscript:msgbox(1))',
		'[x](//evil.example/path)',
		'[x](https://ok.example/" onmouseover="alert(1))',
		'<a href="javascript:alert(1)">x</a>',
		'**bold** <svg/onload=alert(1)>',
		'`code` <iframe src=//evil.example>',
		'![x](https://ok.example/a.png"onerror="alert(1))',
		'[x](https://ok.example/&#34;onmouseover=alert(1))'
	];

	for (const payload of hostile) {
		it(`neutralises ${payload.slice(0, 42)}`, () => {
			const html = renderMarkdown(payload);
			expect(html).not.toMatch(/<(script|iframe|svg|object|embed|style)\b/i);
			for (const { name, value } of attributes(html)) {
				expect(ALLOWED.has(name), `attribute ${name} is allowed`).toBe(true);
				if (name === 'href' || name === 'src') {
					expect(value, `${name} keeps a safe scheme`).toMatch(SAFE_URL);
				}
				expect(value).not.toMatch(/[<>]/);
			}
		});
	}

	it('keeps ordinary links and images working', () => {
		const html = renderMarkdown(
			'[site](https://example.com/a?b=1&c=2) and ![pic](https://example.com/p.png)'
		);
		expect(html).toContain('href="https://example.com/a?b=1&amp;c=2"');
		expect(html).toContain('src="https://example.com/p.png"');
	});

	it('keeps the formatting the site supports', () => {
		const html = renderMarkdown('# Title\n\n**bold** *italic* `code` ||spoiler||');
		expect(html).toContain('<h3>Title</h3>');
		expect(html).toContain('<strong>bold</strong>');
		expect(html).toContain('<em>italic</em>');
		expect(html).toContain('<code>code</code>');
	});
});

describe('inline spoilers', () => {
it('marks a spoiler with the class the theme repaints in December', () => {
const html = renderMarkdown('before ||the twist|| after');

expect(html).toContain('group-spoiler');
expect(html).toContain('text-transparent');
expect(html).toContain('the twist');
});

it('does not let a spoiler swallow the rest of the line', () => {
const html = renderMarkdown('||one|| and ||two||');

expect(html.match(/group-spoiler/g)).toHaveLength(2);
});
});
