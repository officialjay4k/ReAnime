/**
 * Removes a throwaway QA account through the API.
 *
 * The QA scripts run against the live origin, so every account they create is a
 * real row in the member table. Deleting it at the end of the run is not enough:
 * a failed step used to skip the cleanup and leave the account behind, and the
 * table grew by one per run. These helpers delete by session token, which needs
 * no database credential, and install handlers so a crash still sweeps.
 */
const DELETE_PATH = '/api/v1/test/account-delete';

export async function accountToken(origin, identifier, password) {
	const res = await fetch(`${origin}/api/v1/auth/login`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier, password })
	});
	const jars = res.headers.getSetCookie?.() ?? [];
	const jar = jars.find((c) => c.startsWith('project_r_token='));
	return jar ? jar.split(';')[0] : '';
}

export async function deleteAccount(origin, cookie) {
	if (!cookie) return false;
	const res = await fetch(`${origin}${DELETE_PATH}`, { method: 'POST', headers: { cookie } });
	return res.ok;
}

/**
 * Sweeps on crash. The resolver may return a promise, which lets a caller fall
 * back to signing in as the throwaway account when the run died before it could
 * capture a cookie. The handler stays async on purpose: Node keeps the loop alive
 * while the delete is in flight, so the row is gone before the process exits.
 */
export function sweepOnExit(origin, resolve) {
	let done = false;
	const run = async (label, error) => {
		if (done) return;
		done = true;
		console.error(`\n${label}:`, error instanceof Error ? error.message : error);
		const cookie = await Promise.resolve(resolve()).catch(() => '');
		const removed = await deleteAccount(origin, cookie).catch(() => false);
		console.error(removed ? 'throwaway account removed' : 'throwaway account could not be removed');
		process.exit(1);
	};
	process.on('uncaughtException', (error) => void run('uncaught exception', error));
	process.on('unhandledRejection', (error) => void run('unhandled rejection', error));
}
