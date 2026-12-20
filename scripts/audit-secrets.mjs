/**
 * Nothing that can reach the database may ship to the browser.
 *
 * Run after a build: `node scripts/audit-secrets.mjs`. It scans the client
 * output for connection strings, service keys and the names of the server-only
 * environment variables. A hit fails the run, so a stray `import` from a server
 * module into a component is caught before it is deployed rather than after.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['.svelte-kit/output/client', 'build/client', '.vercel/output/static'].filter(existsSync);
if (!roots.length) {
	console.error('no client build found; run a build first');
	process.exit(1);
}

const patterns = [
	{ name: 'postgres connection string', re: /postgres(ql)?:\/\/[^\s"'`]+/i },
	{ name: 'supabase url', re: /https:\/\/[a-z0-9]{20}\.supabase\.co/i },
	{ name: 'service role key', re: /service_role/i },
	{ name: 'jwt-shaped service key', re: /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/ },
	{ name: 'database url variable', re: /\bDATABASE_URL\b/ },
	{ name: 'pg schema variable', re: /\bPG_SCHEMA\b/ },
	{ name: 'stream secret variable', re: /\bSTREAM_TOKEN_SECRET\b/ },
	{ name: 'smtp password variable', re: /\bSMTP_PASS(WORD)?\b/ }
];

const walk = (dir, out = []) => {
	for (const entry of readdirSync(dir)) {
		const path = join(dir, entry);
		const stat = statSync(path);
		if (stat.isDirectory()) walk(path, out);
		else out.push(path);
	}
	return out;
};

let scanned = 0;
const hits = [];
for (const root of roots) {
	for (const file of walk(root)) {
		if (!/\.(js|mjs|css|html|json|map|txt|webmanifest)$/.test(file)) continue;
		scanned++;
		const text = readFileSync(file, 'utf8');
		for (const { name, re } of patterns) {
			const match = text.match(re);
			if (match) hits.push({ file, name, sample: match[0].slice(0, 40) });
		}
	}
}

console.log(`scanned ${scanned} client files under ${roots.join(', ')}`);
if (hits.length) {
	for (const hit of hits) console.error(`LEAK ${hit.name} in ${hit.file}: ${hit.sample}...`);
	process.exit(1);
}
console.log('PASS no database credential or server-only variable in the client bundle');
