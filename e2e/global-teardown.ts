import { existsSync, readFileSync, rmSync } from 'node:fs';
import { BASELINE_FILE, countDrift, dropStore, isLocalTarget, readMemberCount } from './store';

/**
 * Fails the run when the member table did not come back to where it started.
 *
 * The flow tests sign members up, and every one of those has to be gone again by
 * the time the last test finishes — otherwise a run leaves accounts behind and
 * the table grows by one per test forever. Asserting it here means the check
 * lives with the tests that create the rows, rather than in a wrapper a developer
 * can skip.
 */
export default async function globalTeardown(): Promise<void> {
	const base = process.env.BASE_URL ?? process.env.VISUAL_BASE_URL ?? 'http://127.0.0.1:12003';
	if (!isLocalTarget(base)) return;
	try {
		if (!existsSync(BASELINE_FILE)) return;
		const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as {
			base: string;
			users: number | null;
		};
		if (baseline.base !== base) return;
		const current = await readMemberCount(base).catch(() => null);
		const { drift, ok } = countDrift(baseline.users, current);
		if (!ok)
			throw new Error(
				`the run changed the member table: ${baseline.users} -> ${current} (${drift > 0 ? '+' : ''}${drift}). ` +
					'A test signed a member up and did not delete the account.'
			);
	} finally {
		rmSync(BASELINE_FILE, { force: true });
		dropStore();
	}
}
