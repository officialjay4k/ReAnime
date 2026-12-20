import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isLocalTarget, resetStore } from './store';

/**
 * Newest modification time under the directories the server bundle is built from.
 *
 * `node server.js` serves whatever sits in `build/`, and a plain `vite build`
 * writes a Vercel function instead of that directory. A bundle from an older
 * commit therefore keeps answering long after the source moved on — the suite
 * once passed a detail-page crash the working tree had already fixed, because it
 * was testing a bundle three commits old.
 */
function newestSourceMtime(root: string): number {
	let newest = 0;
	const walk = (dir: string) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) walk(path);
			else newest = Math.max(newest, statSync(path).mtimeMs);
		}
	};
	for (const dir of ['src', 'data', 'static']) {
		try {
			walk(join(root, dir));
		} catch {
			// A checkout without one of these contributes nothing.
		}
	}
	return newest;
}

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

	const bundle = join(process.cwd(), 'build', 'handler.js');
	let bundleMtime: number;
	try {
		bundleMtime = statSync(bundle).mtimeMs;
	} catch {
		throw new Error(
			`no server bundle at ${bundle}. Run \`npm run build:node\` — plain \`npm run build\` targets Vercel and writes no build/ directory.`
		);
	}
	const sourceMtime = newestSourceMtime(process.cwd());
	if (sourceMtime > bundleMtime) {
		const minutes = Math.round((sourceMtime - bundleMtime) / 60000);
		throw new Error(
			`build/ is ${minutes} min older than the working tree. Run \`npm run build:node\` so the suite tests the code you just changed.`
		);
	}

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
