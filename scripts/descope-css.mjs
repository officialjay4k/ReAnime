// Upstream ships scoped CSS: every selector carries the component's hash class
// (`c-1fr2k0x`). Our markup does not, so strip the scope from a vendored sheet.
import { readFileSync, writeFileSync } from 'node:fs';

const [src, dest, scope] = process.argv.slice(2);
if (!src || !dest || !scope) {
	console.error('usage: descope-css.mjs <src> <dest> <scope-class>');
	process.exit(1);
}

const css = readFileSync(src, 'utf8');
const out = css
	.replaceAll(`:where(.${scope})`, '')
	.replaceAll(`.${scope}`, '')
	.replace(/\s*,\s*(?=[,{])/g, '')
	.replace(/\s*\{/g, ' {');

writeFileSync(dest, out);
console.log(`${dest}: ${css.length} -> ${out.length} bytes`);
