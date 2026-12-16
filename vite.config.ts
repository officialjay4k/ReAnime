import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
plugins: [sveltekit()],
server: { host: '0.0.0.0', port: 12000, strictPort: false },
preview: { host: '0.0.0.0', port: 12000, strictPort: false },
test: { include: ['tests/**/*.test.ts'], environment: 'node' }
});
