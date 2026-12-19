type SentryModule = typeof import('@sentry/sveltekit');

let started = false;
let sdk: Promise<SentryModule> | null = null;

// ~1 MB of SDK that stays out of the server bundle until it is needed.
const loadSdk = () => (sdk ??= import('@sentry/sveltekit'));

/** Server-side error reporting; a no-op until SENTRY_DSN is configured. */
export function initSentry(): void {
	if (started || !process.env.SENTRY_DSN) return;
	started = true;
	void loadSdk().then((Sentry) =>
		Sentry.init({
			dsn: process.env.SENTRY_DSN,
			environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? 'production',
			tracesSampleRate: 0
		})
	);
}

export function captureError(error: unknown, context?: Record<string, unknown>): void {
	if (!process.env.SENTRY_DSN) {
		console.error('[error]', error);
		return;
	}
	initSentry();
	void loadSdk().then((Sentry) =>
		Sentry.withScope((scope) => {
			if (context) scope.setContext('request', context);
			Sentry.captureException(error);
		})
	);
}
