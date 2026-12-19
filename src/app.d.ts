// See https://svelte.dev/docs/kit/types#app
declare global {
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
