import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { schemaName } from '../src/lib/server/pg';

/**
 * Two documents answer to `state/main`: `reanime` is the live one and `cloudhub`
 * is a copy frozen at the split. A deploy that named the wrong schema would serve
 * the frozen member list and drop everything written since, so the name is pinned
 * in one place and checked from every other.
 */
describe('the document schema', () => {
	const wrangler = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
	const pgSource = readFileSync(new URL('../src/lib/server/pg.ts', import.meta.url), 'utf8');
	const cleanup = readFileSync(new URL('../scripts/qa-cleanup.mjs', import.meta.url), 'utf8');

	const declared = (text: string, pattern: RegExp): string => {
		const match = text.match(pattern);
		expect(match, `no match for ${pattern}`).not.toBeNull();
		return String(match?.[1]);
	};

	it('is reanime in wrangler.toml', () => {
		expect(declared(wrangler, /PG_SCHEMA\s*=\s*"([^"]+)"/)).toBe('reanime');
	});

	it('defaults to reanime in the store', () => {
		expect(declared(pgSource, /PG_SCHEMA \?\? '([^']+)'/)).toBe('reanime');
	});

	it('defaults to reanime in the purge tool', () => {
		expect(declared(cleanup, /PG_SCHEMA \?\? '([^']+)'/)).toBe('reanime');
	});

	it('is the name the store reports for cache keys', () => {
		expect(schemaName()).toBe('reanime');
	});
});
