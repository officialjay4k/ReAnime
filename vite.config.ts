import { sveltekit } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	server: { host: '0.0.0.0', port: 12000, strictPort: false },
	preview: { host: '0.0.0.0', port: 12000, strictPort: false },
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node'
	}
});
