// The vendored upstream sheet carries a handful of responsive utilities at the
// top level, outside the `@media` block that is supposed to scope them. Because
// they win at every width, a 390px phone lays pages out at desktop proportions
// and the content overflows the viewport. This script wraps each of those stray
// rules in the breakpoint the class name declares and leaves everything else
// byte-for-byte alone, so the sheet stays a copy of upstream apart from the fix.
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'src/lib/vendor/bundle.css';
const BREAKPOINTS = { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' };
const VARIANT = /^\.(sm|md|lg|xl|2xl)\\:/;

function blocks(css) {
	const out = [];
	let i = 0;
	while (i < css.length) {
		const open = css.indexOf('{', i);
		if (open === -1) break;
		let depth = 1;
		let j = open + 1;
		while (j < css.length && depth > 0) {
			if (css[j] === '{') depth++;
			else if (css[j] === '}') depth--;
			j++;
		}
		out.push({
			prelude: css.slice(i, open).trim(),
			body: css.slice(open + 1, j - 1),
			start: i,
			end: j
		});
		i = j;
	}
	return out;
}

const css = readFileSync(FILE, 'utf8');
const parts = [];
let cursor = 0;
let wrapped = 0;

for (const block of blocks(css)) {
	if (block.prelude.startsWith('@')) continue;
	const selectors = block.prelude.split(',').map((sel) => sel.trim());
	if (!selectors.every((sel) => VARIANT.test(sel))) continue;
	const prefix = selectors[0].match(VARIANT)[1];
	parts.push(css.slice(cursor, block.start));
	parts.push(`@media (min-width: ${BREAKPOINTS[prefix]}){${block.prelude}{${block.body}}}`);
	cursor = block.end;
	wrapped++;
}
parts.push(css.slice(cursor));

writeFileSync(FILE, parts.join(''));
console.log(`wrapped ${wrapped} stray breakpoint rules in ${FILE}`);
