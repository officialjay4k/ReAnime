import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit()],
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
		isolate: true
	}
});
