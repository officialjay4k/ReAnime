import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

// A fixture-only renderer: components mount with hand-written props, so UI can be
// checked while the database is frozen. Nothing here is served by the app.
export default defineConfig({
        root,
        plugins: [svelte({ configFile: false })],
        resolve: {
                alias: [
                        { find: /^\$app\/.*$/, replacement: fileURLToPath(new URL('./app-stubs.ts', import.meta.url)) },
                        { find: '$lib', replacement: fileURLToPath(new URL('../../src/lib', import.meta.url)) }
                ]
        },
        server: { port: 12005, strictPort: true }
});
