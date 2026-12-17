import * as Sentry from '@sentry/sveltekit';

let started = false;

/** Server-side error reporting; a no-op until SENTRY_DSN is configured. */
export function initSentry(): void {
if (started || !process.env.SENTRY_DSN) return;
started = true;
Sentry.init({
dsn: process.env.SENTRY_DSN,
environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? 'production',
tracesSampleRate: 0
});
}

export function captureError(error: unknown, context?: Record<string, unknown>): void {
if (!process.env.SENTRY_DSN) {
console.error('[error]', error);
return;
}
initSentry();
Sentry.withScope((scope) => {
if (context) scope.setContext('request', context);
Sentry.captureException(error);
});
}
