#!/usr/bin/env node
/**
 * Run SQL against the production Postgres, the way the app connects to it.
 *
 *   node scripts/db.mjs "select 1"
 *   node scripts/db.mjs --file migrations/001-indexes.sql
 *   echo "select 1" | node scripts/db.mjs
 *
 * The connection string is read from DATABASE_URL and never printed. `sslmode` is
 * stripped from it first: pg-connection-string reads `require` as `verify-full`,
 * which rejects the pooler's chain, so SSL is set explicitly instead — the same
 * thing `src/lib/server/pg.ts` does.
 */
import { readFileSync } from 'node:fs';
import { Client } from 'pg';

const arg = process.argv.slice(2);
const sql = arg[0] === '--file' ? readFileSync(arg[1], 'utf8') : arg.join(' ') || readFileSync(0, 'utf8');

if (!sql.trim()) {
	console.error('usage: node scripts/db.mjs "<sql>" | --file <path> | < file');
	process.exit(2);
}
if (!process.env.DATABASE_URL) {
	console.error('DATABASE_URL is not set');
	process.exit(2);
}

const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete('sslmode');

const client = new Client({
	connectionString: url.toString(),
	ssl: { rejectUnauthorized: false },
	application_name: 'reanime-db-cli'
});

const started = Date.now();
await client.connect();
try {
	const result = await client.query(sql);
	const batches = Array.isArray(result) ? result : [result];
	for (const batch of batches) {
		if (batch.rows?.length) console.table(batch.rows);
		else console.log(`ok — ${batch.command ?? 'done'}${batch.rowCount != null ? ` (${batch.rowCount})` : ''}`);
	}
} finally {
	await client.end();
}
console.error(`[db] ${Date.now() - started}ms`);
