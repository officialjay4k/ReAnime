/**
 * The flow tests sign members up, and a signup writes a row wherever the server
 * keeps its document. When that server is pointed at the production database,
 * every run leaves another account behind — which is how the user table grew to
 * thirty accounts that were all test probes.
 *
 * So a local run gets its own store: `.tmp/e2e-store/db.json`, thrown away
 * before the first test and again after the last one. Nothing here touches
 * Postgres, and `DATABASE_URL` is blanked for the server the config starts so a
 * stray export in the shell cannot point the tests at production.
 */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const STORE_DIR = '.tmp/e2e-store';
export const LOCAL_ORIGIN = 'http://127.0.0.1:12003';

/** True when the suite is aimed at a server we start, rather than a deployed host. */
export const isLocalTarget = (base: string): boolean =>
	/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(base);

export function resetStore(): void {
	if (existsSync(STORE_DIR)) rmSync(STORE_DIR, { recursive: true, force: true });
	mkdirSync(STORE_DIR, { recursive: true });
}

export function dropStore(): void {
	rmSync(STORE_DIR, { recursive: true, force: true });
}

export const storeFile = (): string => join(STORE_DIR, 'db.json');

/** Where the member count at the start of the run is kept for the teardown check. */
export const BASELINE_FILE = '.tmp/e2e-members.json';

/**
 * The member count the server reports, or null when the answer has no number
 * (a store that was never loaded reports null rather than loading 30 kB for a
 * liveness probe).
 */
export async function readMemberCount(base: string): Promise<number | null> {
	const res = await fetch(new URL('/api/v1/health?fresh=1&store=1', base));
	if (!res.ok) throw new Error(`health answered HTTP ${res.status}`);
	const health = (await res.json()) as { users?: number | null };
	return typeof health.users === 'number' ? health.users : null;
}

/**
 * How the run changed the member table. A flow test signs members up and deletes
 * them again, so the count must come back to where it started; anything else means
 * an account survived the run.
 */
export function countDrift(
	baseline: number | null,
	current: number | null
): { drift: number; ok: boolean } {
	if (baseline === null || current === null) return { drift: 0, ok: true };
	return { drift: current - baseline, ok: current === baseline };
}
