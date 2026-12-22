import { sveltekit } from '@sveltejs/kit/vite';
import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

/**
 * The commit a build came from, and when it was made. The health probe reports
 * both so a stale deployment is a fact rather than a suspicion.
 */
const commit = (() => {
	try {
		return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
	} catch {
		return process.env.GITHUB_SHA?.slice(0, 7) ?? 'unknown';
	}
})();

export default defineConfig({
	plugins: [sveltekit()],
	define: {
		__BUILD_COMMIT__: JSON.stringify(commit),
		__BUILD_TIME__: JSON.stringify(new Date().toISOString())
	},
	server: { host: '0.0.0.0', port: 12000, strictPort: false },
	preview: { host: '0.0.0.0', port: 12000, strictPort: false },
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
		// Every worker gets its own data dir: a unit test must never touch the
		// runtime database a dev server is serving from.
		setupFiles: ['tests/isolate-data-dir.ts'],
		// Files share a process by default, and the store keeps module state (the
		// document, its mtime, the write epoch). Without isolation one suite sees
		// another's users and the flake looks like a lost friend request.
		isolate: true,
		// CI runners are slower and some suites load the whole catalogue; the default
		// 5s ceiling tripped there while passing locally in under a second.
		testTimeout: 30_000
	}
});
