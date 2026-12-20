import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { BASELINE_FILE, isLocalTarget, readMemberCount, resetStore } from './store';

/**
 * Prepares the store and proves the server is the throwaway one.
 *
 * `reuseExistingServer` means the server answering on the target may not be the
 * one this config would start — and a server started from a shell that exported
 * `DATABASE_URL` writes every signup to the live document. That is how the
 * production member table collected a hundred probe accounts while the config
 * looked correct. The health payload names the store behind the answer, so the
 * suite refuses to run against anything but the local JSON one.
 */
export default async function globalSetup(): Promise<void> {
	const base = process.env.BASE_URL ?? process.env.VISUAL_BASE_URL ?? 'http://127.0.0.1:12003';
	if (!isLocalTarget(base)) return;

	resetStore();

	const deadline = Date.now() + 60_000;
	let last = '';
	while (Date.now() < deadline) {
		try {
			const res = await fetch(new URL('/api/v1/health?fresh=1', base));
			if (res.ok) {
				const health = (await res.json()) as { database?: string; schema?: string };
				if (health.database !== 'json')
					throw new Error(
						`the server at ${base} reports database=${health.database ?? 'unknown'} ` +
							`(schema ${health.schema ?? 'n/a'}). The flow tests sign members up and must ` +
							'run against the throwaway JSON store: stop that server and let ' +
							'playwright.config.ts start one with DATABASE_URL blanked.'
					);
				return;
			}
			last = `HTTP ${res.status}`;
		} catch (error) {
			if (error instanceof Error && error.message.includes('throwaway JSON store')) throw error;
			last = error instanceof Error ? error.message : String(error);
		}
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	throw new Error(`the server at ${base} never answered (${last})`);
}
