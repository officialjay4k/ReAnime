// See https://svelte.dev/docs/kit/types#app
declare global {
	// Injected by vite.config.ts; see src/lib/server/build-info.ts.
	const __BUILD_COMMIT__: string;
	const __BUILD_TIME__: string;

	namespace App {
		interface Platform {
			env?: {
				HYPERDRIVE?: { connectionString: string };
			};
			cf?: unknown;
			ctx?: { waitUntil(promise: Promise<unknown>): void };
		}
	}
}

export {};
