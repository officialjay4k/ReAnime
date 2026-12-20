/**
 * Guards the guard: a test run must be structurally unable to write to the live
 * document.
 *
 * The production member table reached a hundred probe accounts because the suite
 * inherited `DATABASE_URL` from the shell, `pgEnabled()` only asks whether that
 * variable is set, and every fixture signup therefore committed to `reanime`.
 * These assertions fail the suite if that path ever reopens — they are about the
 * harness, not the product.
 */
import { describe, expect, it } from 'vitest';
import { dataDir, db, save } from '../src/lib/server/db';
import { pgEnabled } from '../src/lib/server/pg';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

describe('test isolation', () => {
	it('has no database credential in the process', () => {
		expect(process.env.DATABASE_URL ?? '').toBe('');
		expect(process.env.REANIME_TEST_STORE).toBe('1');
	});

	it('reports postgres as disabled', () => {
		expect(pgEnabled()).toBe(false);
	});

	it('refuses a URL bound after the fact', async () => {
		const { setDatabaseUrl } = await import('../src/lib/server/pg');
		setDatabaseUrl('postgres://probe:probe@127.0.0.1:1/probe');
		expect(pgEnabled()).toBe(false);
		setDatabaseUrl(null);
	});

	it('writes into the throwaway directory', () => {
		const before = db().users.length;
		save();
		expect(dataDir()).toBe(process.env.REANIME_DATA_DIR);
		expect(existsSync(join(dataDir(), 'db.json'))).toBe(true);
		expect(db().users.length).toBe(before);
	});
});
