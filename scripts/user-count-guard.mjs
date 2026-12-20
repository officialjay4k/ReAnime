/**
 * Fails when a test run leaves accounts behind.
 *
 * Reads the member count from a target, runs a command, reads it again, and exits
 * non-zero if the count moved. Used to wrap the browser suite so a signup that
 * forgets to delete its account fails CI instead of quietly growing the live
 * member table — which is how it reached a hundred probe accounts.
 *
 *   node scripts/user-count-guard.mjs --url http://127.0.0.1:12003 -- npx playwright test
 *
 * The count comes from `/api/v1/health` (`counts.users`), so no credential is
 * needed and nothing is written. A target that does not expose the count is
 * reported and skipped rather than guessed at.
 */
import { spawn } from 'node:child_process';

const argv = process.argv.slice(2);
const split = argv.indexOf('--');
const options = split === -1 ? argv : argv.slice(0, split);
const command = split === -1 ? [] : argv.slice(split + 1);

const flag = (name, fallback) => {
	const at = options.indexOf(`--${name}`);
	return at === -1 ? fallback : options[at + 1];
};

const url = flag('url', process.env.BASE_URL ?? 'http://127.0.0.1:12003');
const tolerance = Number(flag('tolerance', '0'));

const count = async () => {
	const res = await fetch(new URL('/api/v1/health?fresh=1&store=1', url));
	if (!res.ok) throw new Error(`health answered ${res.status}`);
	const body = await res.json();
	const users = body?.users ?? body?.counts?.users;
	if (typeof users !== 'number') throw new Error('health does not report a user count');
	return users;
};

const run = (args) =>
	new Promise((resolve) => {
		const child = spawn(args[0], args.slice(1), { stdio: 'inherit', shell: false });
		child.on('exit', (code) => resolve(code ?? 1));
	});

if (!command.length) {
	console.error('usage: node scripts/user-count-guard.mjs --url <base> -- <command…>');
	process.exit(2);
}

let before;
try {
	before = await count();
} catch (error) {
	console.error(`cannot read the member count at ${url}: ${error.message}`);
	console.error('refusing to run the suite without a baseline');
	process.exit(2);
}

const code = await run(command);

let after;
try {
	after = await count();
} catch (error) {
	console.error(`cannot read the member count after the run: ${error.message}`);
	process.exit(2);
}

const delta = after - before;
console.log(`member count ${before} -> ${after} (${delta >= 0 ? '+' : ''}${delta})`);

if (delta > tolerance) {
	console.error(
		`FAIL: the run left ${delta} account(s) behind. Every test that signs up must ` +
			'delete its account (see the afterEach hook in e2e/flows.spec.ts) or run ' +
			'against a throwaway store.'
	);
	process.exit(1);
}

process.exit(code);
