/**
 * Keeps the member table clean until the store fix ships.
 *
 * The deployed build merges a warm isolate's copy back into the document, so a
 * browser tab that has been open since before a purge writes the removed accounts
 * back on its next counter update. The fix (`reset_token` in `db.ts`) is in `main`
 * but production serves the older build, so until the next deploy the only thing
 * that holds is a purge that repeats.
 *
 *   node scripts/purge-watch.mjs --schema reanime --every 120
 *
 * Prints one line per round so it can run under nohup or an automation. Stops
 * after `--rounds` rounds (default: forever).
 */
import { spawnSync } from 'node:child_process';

const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > 0 ? process.argv[i + 1] : fallback;
};
const schema = arg('schema', 'reanime');
const every = Number(arg('every', '120')) * 1000;
const rounds = Number(arg('rounds', '0')) || Infinity;

const count = () =>
	new Promise((resolve) => {
		const probe = spawnSync(
			process.execPath,
			[
				'-e',
				"const pg=require('pg');(async()=>{const u=new URL(process.env.DATABASE_URL);" +
					"u.searchParams.delete('sslmode');const c=new pg.Client({connectionString:u.toString()," +
					'ssl:{rejectUnauthorized:false}});await c.connect();const q=await c.query(' +
					`"select jsonb_array_length(doc->'users') n from ${schema}.state where id='main'");` +
					'process.stdout.write(String(q.rows[0].n));await c.end();})()'
			],
			{ env: process.env, encoding: 'utf8' }
		);
		resolve(Number(probe.stdout) || 0);
	});

for (let round = 1; round <= rounds; round++) {
	const before = await count();
	const sweep = spawnSync('node', ['scripts/qa-cleanup.mjs', '--apply'], {
		env: { ...process.env, PG_SCHEMA: schema },
		encoding: 'utf8'
	});
	const line =
		(sweep.stdout ?? '').split('\n').find((l) => l.startsWith('accounts:')) ?? 'no output';
	const after = await count();
	console.log(
		`${new Date().toISOString()} round ${round}: ${before} -> ${after} users | ${line.trim()}`
	);
	if (round < rounds) await new Promise((r) => setTimeout(r, every));
}
